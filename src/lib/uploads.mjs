// QuotePilot file uploads — validated, allowlisted, storage-abstracted.
//
// Validation is fail-closed and layered:
//   1. The declared content type AND the file extension must both be on the
//      allowlist and must agree with each other.
//   2. The size must be > 0 and <= the configured cap.
//   3. The content's magic bytes must match the declared type (binary
//      formats), and executable/script signatures are refused outright —
//      including for the text types, which must decode as plain text.
// Storage sits behind a two-method interface (put/get). MemoryUploadStore
// serves demo mode and tests; LocalUploadStore writes to a configured
// directory under generated names (the original filename is metadata only,
// never a filesystem path); S3UploadStore writes to any S3-compatible
// object store (AWS S3, Cloudflare R2, Backblaze B2, ...) over signed
// HTTPS requests — the durable production option on serverless hosts,
// where the local filesystem (including /tmp) is ephemeral.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash, createHmac, randomUUID} from 'node:crypto';
import {HttpError} from './validators.mjs';

export const UPLOAD_TYPES={
  'image/png':['.png'],
  'image/jpeg':['.jpg','.jpeg'],
  'image/gif':['.gif'],
  'image/webp':['.webp'],
  'application/pdf':['.pdf'],
  'text/plain':['.txt'],
  'text/csv':['.csv'],
};
export const DEFAULT_UPLOAD_MAX_BYTES=5*1024*1024;

function hasMagic(data,prefix){return data.length>=prefix.length&&prefix.every((b,i)=>data[i]===b);}
function looksExecutable(data){
  if(hasMagic(data,[0x4d,0x5a]))return true;                       // MZ (DOS/Windows exe)
  if(hasMagic(data,[0x7f,0x45,0x4c,0x46]))return true;             // ELF
  if(hasMagic(data,[0x23,0x21]))return true;                       // #! script
  if(hasMagic(data,[0xca,0xfe,0xba,0xbe]))return true;             // Mach-O / Java class
  return false;
}
function magicMatches(contentType,data){
  switch(contentType){
    case 'image/png':return hasMagic(data,[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
    case 'image/jpeg':return hasMagic(data,[0xff,0xd8,0xff]);
    case 'image/gif':return data.subarray(0,4).toString('ascii')==='GIF8';
    case 'image/webp':return data.subarray(0,4).toString('ascii')==='RIFF'&&data.subarray(8,12).toString('ascii')==='WEBP';
    case 'application/pdf':return data.subarray(0,4).toString('ascii')==='%PDF';
    case 'text/plain':
    case 'text/csv':{
      const text=data.toString('utf8');
      if(text.includes('\uFFFD'))return false;
      return !/^\s*<(html|script|!doctype)/i.test(text);
    }
    default:return false;
  }
}

export function validateUpload({filename,contentType,data,maxBytes=DEFAULT_UPLOAD_MAX_BYTES}){
  if(typeof filename!=='string'||!filename.trim()||filename.length>160)throw new HttpError(400,'A valid filename is required');
  const base=filename.split(/[\\/]/).pop();
  const ext=path.extname(base).toLowerCase();
  const type=String(contentType||'').split(';')[0].trim().toLowerCase();
  const extensions=UPLOAD_TYPES[type];
  if(!extensions)throw new HttpError(400,'File type is not allowed');
  if(!extensions.includes(ext))throw new HttpError(400,'File extension does not match its type');
  if(!Buffer.isBuffer(data)||data.length===0)throw new HttpError(400,'File is empty');
  if(data.length>maxBytes)throw new HttpError(413,'File exceeds the upload size limit');
  if(looksExecutable(data))throw new HttpError(400,'Executable or script content is not allowed');
  if(!magicMatches(type,data))throw new HttpError(400,'File content does not match its declared type');
  return {filename:base,contentType:type,ext,size:data.length};
}

export class MemoryUploadStore {
  constructor(){this.files=new Map();}
  async put(ref,data){this.files.set(ref,Buffer.from(data));return ref;}
  async get(ref){const data=this.files.get(ref);if(!data)throw new HttpError(404,'Stored file not found');return data;}
}

function assertRef(ref){if(!/^[A-Za-z0-9._-]+$/.test(ref)||ref.includes('..'))throw new HttpError(400,'Invalid storage reference');}

export class LocalUploadStore {
  constructor({dir}){if(!dir)throw new Error('Upload directory required');this.dir=dir;this.ready=null;}
  async ensure(){if(!this.ready)this.ready=mkdir(this.dir,{recursive:true});await this.ready;}
  refPath(ref){assertRef(ref);return path.join(this.dir,ref);}
  async put(ref,data){await this.ensure();await writeFile(this.refPath(ref),data);return ref;}
  async get(ref){await this.ensure();const target=this.refPath(ref);try{return await readFile(target);}catch{throw new HttpError(404,'Stored file not found');}}
}

export function newUploadRef(ext){return `upl_${randomUUID().replace(/-/g,'')}${ext}`;}

// --- S3-compatible durable store (AWS SigV4, no SDK dependency) ---
// Path-style addressing: PUT/GET {endpoint}/{bucket}/{ref}. Works with AWS
// S3, Cloudflare R2 (region "auto"), Backblaze B2, and MinIO. Credentials
// come only from server-side environment configuration; nothing about the
// store is exposed to clients beyond the opaque storage ref.
function sha256Hex(data){return createHash('sha256').update(data).digest('hex');}
function hmac(key,data){return createHmac('sha256',key).update(data).digest();}
export class S3UploadStore {
  constructor({endpoint,bucket,accessKeyId,secretAccessKey,region='us-east-1',fetchImpl=null}={}){
    if(!endpoint||!bucket||!accessKeyId||!secretAccessKey)throw new Error('S3 upload store requires endpoint, bucket, accessKeyId and secretAccessKey');
    let url;try{url=new URL(endpoint);}catch{throw new Error('S3 upload endpoint must be a valid URL');}
    if(!['https:','http:'].includes(url.protocol))throw new Error('S3 upload endpoint must be an HTTP(S) URL');
    this.endpoint=endpoint.replace(/\/$/,'');
    this.host=url.host;
    this.bucket=bucket;
    this.accessKeyId=accessKeyId;
    this.secretAccessKey=secretAccessKey;
    this.region=region||'us-east-1';
    this.fetchImpl=fetchImpl||globalThis.fetch;
  }
  objectUrl(ref){assertRef(ref);return `${this.endpoint}/${this.bucket}/${ref}`;}
  authorization(method,ref,payloadHash,amzDate){
    const canonicalHeaders=`host:${this.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders='host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest=[method,`/${this.bucket}/${ref}`,'',canonicalHeaders,signedHeaders,payloadHash].join('\n');
    const dateStamp=amzDate.slice(0,8);
    const scope=`${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign=['AWS4-HMAC-SHA256',amzDate,scope,sha256Hex(canonicalRequest)].join('\n');
    const kDate=hmac(`AWS4${this.secretAccessKey}`,dateStamp);
    const kRegion=hmac(kDate,this.region);
    const kService=hmac(kRegion,'s3');
    const kSigning=hmac(kService,'aws4_request');
    const signature=createHmac('sha256',kSigning).update(stringToSign).digest('hex');
    return `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  }
  async request(method,ref,data=null){
    const body=data?Buffer.from(data):Buffer.alloc(0);
    const payloadHash=sha256Hex(body);
    const amzDate=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const res=await this.fetchImpl(this.objectUrl(ref),{method,headers:{
      'Authorization':this.authorization(method,ref,payloadHash,amzDate),
      'x-amz-content-sha256':payloadHash,
      'x-amz-date':amzDate,
      ...(data?{'Content-Type':'application/octet-stream','Content-Length':String(body.length)}:{}),
    },...(data?{body}:{})});
    return res;
  }
  async put(ref,data){
    const res=await this.request('PUT',ref,data);
    if(!res.ok)throw new HttpError(502,`Upload storage write failed (${res.status})`);
    return ref;
  }
  async get(ref){
    const res=await this.request('GET',ref);
    if(res.status===404)throw new HttpError(404,'Stored file not found');
    if(!res.ok)throw new HttpError(502,`Upload storage read failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
}
