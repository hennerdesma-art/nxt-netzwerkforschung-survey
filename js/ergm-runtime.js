/* One worker per authorized analysis session. Removing its sandbox also cancels PostMessage-mode WebR. */
(function(root){
  'use strict';
  function create(progress){
    const frame=document.createElement('iframe'),channel=new MessageChannel(),port=channel.port1;
    frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');frame.title='R Statistik';
    frame.referrerPolicy='no-referrer';
    let resolveReady,rejectReady,current,closed=false;
    const ready=new Promise((yes,no)=>{resolveReady=yes;rejectReady=no;});
    const timer=setTimeout(()=>close('Zeitüberschreitung beim Laden von WebR. Verbindung prüfen.'),300000);
    function close(message='Abgebrochen'){
      closed=true;clearTimeout(timer);frame.remove();port.close();rejectReady(Error(message));
      current?.reject(Error(message));current=null;
    }
    port.onmessage=({data:{type,value}})=>{
      if(type==='phase')progress(value);
      if(type==='ready'){clearTimeout(timer);resolveReady();}
      if(type==='fatal')close(value);
      if(!current)return;
      if(type==='result'||type==='error'){
        const request=current;current=null;
        if(type==='result')request.resolve(value);else request.reject(Error(value));
      }
    };
    frame.onload=()=>frame.contentWindow?.postMessage('init','*',[channel.port2]);
    frame.src='./webr.html?v=ja11';document.body.append(frame);
    return {close,async run(code){
      await ready;
      if(current||closed)throw Error('R-Sitzung nicht verfügbar.');
      progress('Modell wird geschätzt und geprüft');
      return new Promise((resolve,reject)=>{current={resolve,reject};port.postMessage(code);});
    }};
  }
  root.NXTRuntime=Object.freeze({create});
})(globalThis);
