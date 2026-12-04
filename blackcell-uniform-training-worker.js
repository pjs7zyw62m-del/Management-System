/* On-device DINOv2 feature extractor. Only explicitly cropped uniform pixels are sent to this worker. */
let pipe=null,RawImage=null;
self.onmessage=async e=>{
 const {seq,blob}=e.data||{};if(!Number.isSafeInteger(seq)||!(blob instanceof Blob)||blob.type!=='image/jpeg'||!blob.size||blob.size>2*1024*1024)return;
 try{
  if(!pipe){
   const lib=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
   RawImage=lib.RawImage;lib.env.allowLocalModels=false;lib.env.useBrowserCache=true;
   if(lib.env.backends?.onnx?.wasm){lib.env.backends.onnx.wasm.numThreads=1;lib.env.backends.onnx.wasm.proxy=false}
   pipe=await lib.pipeline('image-feature-extraction','Xenova/dinov2-small',{revision:'c2bb04a',device:'wasm',dtype:'q8'});
  }
  const image=await RawImage.fromBlob(blob),out=await pipe(image),dims=out.dims||[];
  if(dims.at(-1)!==384||!out.data||out.data.length<384)throw Error('Unexpected model feature shape');
  // DINOv2's first token is its global CLS representation. Never mix other model versions.
  const vector=Array.from(out.data.slice(0,384),Number),norm=Math.hypot(...vector);
  if(!Number.isFinite(norm)||norm===0)throw Error('Invalid embedding');
  self.postMessage({seq,vector:vector.map(x=>x/norm)});
 }catch(e){self.postMessage({seq,error:'Local DINOv2 could not initialize or process this crop. No reference was saved.'})}
};
