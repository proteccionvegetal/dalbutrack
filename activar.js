(() => {
'use strict';
const code=new URLSearchParams(location.hash.slice(1)).get('invite');
const next=new URL('./',location.href);
if(/^(?:[a-f0-9]{56}|[a-f0-9]{64})$/.test(code||''))next.hash=new URLSearchParams({invite:code}).toString();
location.replace(next.href);
})();
