/**
 * DOM STROY — Firebase-backed data layer.
 * Public customers can read catalog and create orders only.
 * Authenticated admin can manage catalog and all orders.
 */
(function (global) {
  const LOCAL_KEY = "dom_stroy_state_v1";
  const FB_KEY = "dom_stroy_firebase_url";
  const CART_KEY = "dom_stroy_cart_v1";
  const MY_ORDERS_KEY = "dom_stroy_my_orders_v1";
  const SECTION_KEY = "dom_stroy_active_section_v1";
  const AUTH_KEY = "dom_stroy_admin_auth_v1";

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function escapeHtml(str) {
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function formatSum(n) {
    return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so‘m";
  }
  function formatTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString("uz-UZ", {hour:"2-digit",minute:"2-digit",hour12:false});
  }
  function compressImageFile(file, maxDim=640, quality=0.8) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error("Rasm o‘qishda xatolik"));
      reader.onload=()=>{
        const img=new Image(); img.onerror=()=>reject(new Error("Noto‘g‘ri rasm formati"));
        img.onload=()=>{
          let {width,height}=img;
          if(width>maxDim||height>maxDim){
            if(width>=height){height=Math.round(height*maxDim/width);width=maxDim;}
            else{width=Math.round(width*maxDim/height);height=maxDim;}
          }
          const canvas=document.createElement("canvas"); canvas.width=width;canvas.height=height;
          const ctx=canvas.getContext("2d");ctx.fillStyle="#F4F5F7";ctx.fillRect(0,0,width,height);
          ctx.drawImage(img,0,0,width,height);
          let out=canvas.toDataURL("image/webp",quality);
          if(!out.startsWith("data:image/webp"))out=canvas.toDataURL("image/jpeg",quality);
          resolve(out);
        }; img.src=reader.result;
      }; reader.readAsDataURL(file);
    });
  }
  function normalizeFirebaseUrl(raw) {
    const s = String(raw || "").trim().replace(/\/+$/, "");
    if (!s) return "";
    try {
      const u = new URL(s);
      const host = u.hostname.toLowerCase();
      const legacy = /^[a-z0-9-]+\.firebaseio\.com$/.test(host);
      // Regional RTDB URLs use: <instance>.<region>.firebasedatabase.app
      const regional = /^[a-z0-9-]+\.[a-z0-9-]+\.firebasedatabase\.app$/.test(host);
      if (u.protocol !== "https:" || u.username || u.password || u.port || u.pathname !== "/" || u.search || u.hash || !(legacy || regional)) return "";
      return `https://${host}`;
    } catch (_) {
      return "";
    }
  }
  function defaultState() {
    const seed=global.DOM_STROY_SEED||{sections:[],products:[],orders:[],nextOrderNumber:1049};
    const cfg=global.DOM_STROY_CONFIG||{};
    return {
      sections:clone(seed.sections||[]), products:clone(seed.products||[]), orders:[],
      nextOrderNumber:seed.nextOrderNumber||1049,
      settings:{storeName:cfg.storeName||"DOM STROY",storeSubtitle:cfg.storeSubtitle||"QURILISH MAHSULOTLARI",
        pickupNote:cfg.pickupNote||"Buyurtma tayyor bo‘lgach, kassadan olib, to‘lov qilasiz.",publicBaseUrl:""}
    };
  }
  function normalizeState(raw) {
    const base=defaultState(); if(!raw||typeof raw!=="object")return base;
    const arr=(v,fallback)=>Array.isArray(v)?v:(v&&typeof v==="object"?Object.values(v):fallback);
    return {sections:arr(raw.sections,base.sections),products:arr(raw.products,base.products),
      orders:arr(raw.orders,[]).sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0)),
      nextOrderNumber:Number(raw.nextOrderNumber)||base.nextOrderNumber,settings:{...base.settings,...(raw.settings||{})}};
  }

  class DomStroyStore {
    constructor(){
      this.mode="local";this.firebaseUrl="";this.state=defaultState();this.listeners=new Set();
      this.pollTimer=null;this.authToken="";this.refreshToken="";this.tokenExpiry=0;this.isAdmin=false;
    }
    onChange(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
    emit(){for(const fn of this.listeners){try{fn(this.state,this.mode);}catch(e){console.error(e);}}}
    setAuthSession(session){
      this.authToken=session?.idToken||"";this.refreshToken=session?.refreshToken||"";
      this.tokenExpiry=Date.now()+Math.max(60,Number(session?.expiresIn||3600)-120)*1000;
      this.isAdmin=Boolean(this.authToken);
    }
    async ensureToken(){
      if(!this.isAdmin||!this.authToken)throw new Error("Admin tizimga kirmagan");
      if(Date.now()<this.tokenExpiry)return this.authToken;
      const apiKey=(global.DOM_STROY_CONFIG||{}).firebaseApiKey;
      const res=await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`,{
        method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:new URLSearchParams({grant_type:"refresh_token",refresh_token:this.refreshToken})
      });
      const data=await res.json();
      if(!res.ok)throw new Error("Admin sessiyasi tugagan. Qayta kiring.");
      this.setAuthSession({idToken:data.id_token,refreshToken:data.refresh_token,expiresIn:data.expires_in});
      sessionStorage.setItem(AUTH_KEY,JSON.stringify({idToken:data.id_token,refreshToken:data.refresh_token,expiresIn:data.expires_in}));
      return this.authToken;
    }
    async request(path, options={}, admin=false){
      const headers={...(options.headers||{})};
      let url=`${this.firebaseUrl}/${path.replace(/^\/+/,"")}`;
      if(admin){
        const token=await this.ensureToken();
        url+=`${url.includes("?")?"&":"?"}auth=${encodeURIComponent(token)}`;
      }
      const res=await fetch(url,{...options,headers,cache:"no-store"});
      if(!res.ok){
        let detail="";try{detail=(await res.text()).slice(0,300);}catch(_){}
        throw new Error(`Firebase xatosi (${res.status}): ${detail||res.statusText}`);
      }
      return res.status===204?null:res.json();
    }
    getFirebaseUrl(){
      const cfg=normalizeFirebaseUrl((global.DOM_STROY_CONFIG||{}).firebaseDbUrl);
      const saved=normalizeFirebaseUrl(localStorage.getItem(FB_KEY));
      return cfg||saved;
    }
    async setFirebaseUrl(raw){
      const url=normalizeFirebaseUrl(raw);if(!url)throw new Error("Firebase URL noto‘g‘ri");
      localStorage.setItem(FB_KEY,url);this.firebaseUrl=url;await this.init(this.authToken?{idToken:this.authToken,refreshToken:this.refreshToken}:null);
      return this.mode;
    }
    async init(session=null){
      if(session)this.setAuthSession(session);
      this.firebaseUrl=this.getFirebaseUrl();
      if(!this.firebaseUrl){this.mode="local";this.loadLocal();this.emit();return this.state;}
      this.mode="firebase";
      await this.refresh();
      if(this.pollTimer)clearInterval(this.pollTimer);
      this.pollTimer=setInterval(()=>this.refresh().catch(e=>console.warn(e)),4000);
      return this.state;
    }
    async refresh(){
      if(this.mode!=="firebase"){this.loadLocal();this.emit();return this.state;}
      const catalog=await this.request("catalog.json");
      const base=normalizeState(catalog||defaultState());
      if(!catalog&&this.isAdmin){
        const seed=defaultState();
        await this.request("catalog.json",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
          sections:seed.sections,products:seed.products,settings:seed.settings,nextOrderNumber:seed.nextOrderNumber
        })},true);
        Object.assign(base,seed);
      }
      if(this.isAdmin){
        const orders=await this.request("orders.json",{},true);
        base.orders=orders&&typeof orders==="object"?Object.entries(orders).map(([id,o])=>({...o,id:o.id||id})): [];
      }else{
        const mine=JSON.parse(localStorage.getItem("dom_stroy_my_order_records_v1")||"[]");
        base.orders=mine;
        for(const o of base.orders){
          try{
            const st=await this.request(`publicOrderStatus/${encodeURIComponent(o.id)}.json`);
            if(st)Object.assign(o,st);
          }catch(_){}
        }
      }
      this.state=base;this.emit();return this.state;
    }
    loadLocal(){
      try{const raw=localStorage.getItem(LOCAL_KEY);this.state=raw?normalizeState(JSON.parse(raw)):defaultState();}
      catch(_){this.state=defaultState();}
    }
    saveLocal(){localStorage.setItem(LOCAL_KEY,JSON.stringify(this.state));this.emit();}
    async saveProduct(product){
      if(!this.isAdmin&&this.mode==="firebase")throw new Error("Admin huquqi kerak");
      const record={id:product.id||`p-${product.sectionId}-${Date.now()}`,sectionId:product.sectionId,
        subcategory:(product.subcategory||"").trim(),brand:(product.brand||"DOM STROY").trim(),
        name:(product.name||"").trim(),shortDesc:(product.shortDesc||"").trim(),
        description:(product.description||product.shortDesc||"").trim(),price:Math.max(0,Math.round(Number(product.price)||0)),
        stockStatus:product.stockStatus||"in_stock",image:product.image||"assets/images/paint-bucket-10l.png"};
      const list=clone(this.state.products);const i=list.findIndex(p=>p.id===record.id);
      if(i>=0)list[i]=record;else list.unshift(record);
      if(this.mode==="firebase"){
        await this.request("catalog/products.json",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(list)},true);
        await this.refresh();
      }else{this.state.products=list;this.saveLocal();}
      return record;
    }
    async deleteProduct(id){
      if(this.mode==="firebase"){
        await this.request("catalog/products.json",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(this.state.products.filter(p=>p.id!==id))},true);
        await this.refresh();return;
      }
      this.state.products=this.state.products.filter(p=>p.id!==id);this.saveLocal();
    }
    async createOrder({sectionId,customerName,customerPhone,note,items}){
      const total=items.reduce((s,it)=>s+it.price*it.qty,0);
      const orderNumber=Date.now()%900000+100000;
      const order={orderNumber,sectionId:sectionId||"01",customerName:String(customerName||"").trim(),
        customerPhone:String(customerPhone||"").trim(),note:String(note||"").trim(),pickupMethod:"Kassadan olish",
        status:"accepted",createdAt:new Date().toISOString(),preparingAt:null,readyAt:null,completedAt:null,total,
        items:items.map(it=>({productId:it.productId,name:it.name,price:it.price,qty:it.qty,image:it.image,checked:false}))};
      if(this.mode==="firebase"){
        const result=await this.request("orders.json",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(order)});
        order.id=result.name;
        const mine=JSON.parse(localStorage.getItem("dom_stroy_my_order_records_v1")||"[]");
        mine.unshift(order);localStorage.setItem("dom_stroy_my_order_records_v1",JSON.stringify(mine.slice(0,15)));
        this.state.orders=mine;this.emit();return order;
      }
      order.id=`ord-${orderNumber}-${Date.now().toString(36)}`;
      this.state.orders=[order,...this.state.orders];this.saveLocal();return order;
    }
    async updateOrder(orderId,patch){
      if(this.mode==="firebase"){
        if(!this.isAdmin)throw new Error("Admin huquqi kerak");
        const old=this.state.orders.find(o=>o.id===orderId);if(!old)return;
        const target={...old,...patch};
        if(patch.status&&patch.status!==old.status){
          const now=new Date().toISOString();
          if(patch.status==="preparing"&&!target.preparingAt)target.preparingAt=now;
          if(patch.status==="ready"){if(!target.preparingAt)target.preparingAt=now;target.readyAt=now;target.items=(target.items||[]).map(it=>({...it,checked:true}));}
          if(patch.status==="completed")target.completedAt=now;
        }
        const writePatch={...patch};
        if(patch.status){
          writePatch.preparingAt=target.preparingAt||null;
          writePatch.readyAt=target.readyAt||null;
          writePatch.completedAt=target.completedAt||null;
          if(patch.status==="ready")writePatch.items=target.items;
        }
        await this.request(`orders/${encodeURIComponent(orderId)}.json`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(writePatch)},true);
        const publicStatus={status:target.status,preparingAt:target.preparingAt||null,readyAt:target.readyAt||null,completedAt:target.completedAt||null};
        await this.request(`publicOrderStatus/${encodeURIComponent(orderId)}.json`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(publicStatus)},true);
        await this.refresh();return;
      }
      const orders=clone(this.state.orders);const target=orders.find(o=>o.id===orderId);if(!target)return;
      Object.assign(target,patch);this.state.orders=orders;this.saveLocal();
    }
    async saveSettings(patch){
      const merged={...this.state.settings,...patch};
      if(this.mode==="firebase"){
        await this.request("catalog/settings.json",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(merged)},true);
        await this.refresh();return;
      }
      this.state.settings=merged;this.saveLocal();
    }
    async saveSections(sections){
      if(this.mode==="firebase"){
        await this.request("catalog/sections.json",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(sections)},true);
        await this.refresh();return;
      }
      this.state.sections=sections;this.saveLocal();
    }
    async importFullState(data){
      if(this.mode==="firebase"){
        const n=normalizeState(data);
        await this.request("catalog.json",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
          sections:n.sections,products:n.products,settings:n.settings,nextOrderNumber:n.nextOrderNumber
        })},true);
        await this.refresh();return;
      }
      this.state=normalizeState(data);this.saveLocal();
    }
  }
  function getCart(){try{return JSON.parse(localStorage.getItem(CART_KEY)||"[]");}catch(_){return[];}}
  function setCart(items){localStorage.setItem(CART_KEY,JSON.stringify(items));}
  function getMyOrderIds(){try{return JSON.parse(localStorage.getItem(MY_ORDERS_KEY)||"[]");}catch(_){return[];}}
  function addMyOrderId(id){const ids=getMyOrderIds().filter(x=>x!==id);ids.unshift(id);localStorage.setItem(MY_ORDERS_KEY,JSON.stringify(ids.slice(0,15)));}
  function getActiveSectionId(){return localStorage.getItem(SECTION_KEY)||"";}
  function setActiveSectionId(id){if(id)localStorage.setItem(SECTION_KEY,id);}
  global.DOM_STROY_UTILS={escapeHtml,formatSum,formatTime,compressImageFile,getCart,setCart,getMyOrderIds,addMyOrderId,getActiveSectionId,setActiveSectionId};
  global.domStroyStore=new DomStroyStore();
})(window);
