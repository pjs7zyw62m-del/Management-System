window.BLACKCELL_CORP_CONFIG=Object.freeze({url:"https://api.blackcellcorp.com",publishableKey:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk2NzkwMzY2LCJleHAiOjE5NTQ0NzAzNjZ9.SPsTqYqI22XFbp9ctxJ6RXSrvyK_WFFe20zNgpaBl94"});


/* Shared site-wide diagnostic hook: inert unless a user explicitly starts a test. */
(()=>{try{
 if(window.__bcSiteDeviceTestLoaded||window.__bcSiteDeviceTestRequested)return;
 const key='bc.device-test.session.v1';
 const load=()=>{try{const s=JSON.parse(localStorage.getItem(key));if(!s||s.until<=Date.now()||s.until-Date.now()>20*60*1000||window.__bcSiteDeviceTestRequested)return;window.__bcSiteDeviceTestRequested=true;const tag=document.createElement('script');tag.src=new URL('/blackcell-site-device-test.js?v=20261220-omega490',location.origin).href;tag.onerror=()=>{window.__bcSiteDeviceTestRequested=false};(document.head||document.documentElement).append(tag)}catch{}};
 window.addEventListener('storage',e=>{if(e.key===key)load()});load();
}catch{}})();
