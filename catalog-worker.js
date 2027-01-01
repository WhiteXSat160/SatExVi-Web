"use strict";
self.onmessage=async event=>{
 const message=event.data||{};
 if(message.type!=="load")return;
 try{
  self.postMessage({type:"progress",message:"در حال دریافت و تجزیه اطلاعات ماهواره‌ها…"});
  const response=await fetch(message.url||"./data/satellites.json",{cache:"no-store"});
  if(!response.ok)throw new Error("HTTP "+response.status);
  const catalog=await response.json();
  if(!Array.isArray(catalog)||!catalog.length)throw new Error("Dataset is empty or invalid");
  self.postMessage({type:"catalog",catalog});
 }catch(error){
  self.postMessage({type:"error",message:error&&error.message?error.message:"Catalog worker failed"});
 }
};
