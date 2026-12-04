/* Optional on-device models. No corporate tokens, media URLs or file paths enter this worker.
 * Downloads pinned public libraries and model weights; inference uses only local thumbnail bytes.
 * Visual rankings are advisory only and never identify nationality or an individual.
 */
const LABELS={
 'a military service uniform or combat uniform':'Military',
 'a law enforcement police officer uniform':'Law Enforcement',
 'a firefighter wearing fire and rescue protective clothing':'Fire & Rescue',
 'an emergency medical service paramedic uniform':'EMS',
 'a civilian airline pilot or cabin crew uniform':'Aviation',
 'a prison corrections officer uniform':'Corrections',
 'a private security guard uniform':'Security',
 'ordinary civilian clothing or an unrelated image':'Other Uniforms'
};
let vision=null,ocr=null;
async function visual(blob){
 if(!vision){
  const {pipeline,env,RawImage}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;env.useBrowserCache=true;
  if(env.backends?.onnx?.wasm){env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false}
  vision={classifier:await pipeline('zero-shot-image-classification','Xenova/clip-vit-base-patch32',{revision:'d15189d',device:'wasm',dtype:'q8'}),RawImage};
 }
 const image=await vision.RawImage.fromBlob(blob);
 const ranked=await vision.classifier(image,Object.keys(LABELS));
 if(!Array.isArray(ranked)||ranked.length<2||!LABELS[ranked[0].label]||LABELS[ranked[0].label]==='Other Uniforms')return null;
 return {category:LABELS[ranked[0].label],score:Number(ranked[0].score),margin:Number(ranked[0].score)-Number(ranked[1].score)}
}
async function lettering(blob){
 if(!ocr){
  const lib=await import('https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/+esm');
  const createWorker=lib.createWorker||lib.default?.createWorker;if(!createWorker)throw Error('OCR runtime unavailable');
  ocr=await createWorker('eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',logger:()=>{}});
 }
 const result=await ocr.recognize(blob);
 return Number(result?.data?.confidence)>=45?String(result.data.text||'').slice(0,1200):''
}
self.onmessage=async event=>{
 const {seq,blob,method}=event.data||{};
 if(!Number.isSafeInteger(seq)||!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<=0||blob.size>524288||!['ocr','visual'].includes(method))return;
 try{const result=method==='ocr'?{ocr:await lettering(blob)}:{visual:await visual(blob)};self.postMessage({seq,...result})}
 catch(e){self.postMessage({seq,error:method==='ocr'?'Local OCR could not initialize or read this preview.':'Local visual model could not initialize or classify this preview.'})}
};
