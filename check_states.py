import asyncio,re,sys,os
from aioesphomeapi import APIClient
K=""
for l in open(r"C:/sk25/secrets.yaml",encoding="utf-8"):
    m=re.match(r'\s*api_encryption_key:\s*"?([A-Za-z0-9+/=]+)"?',l)
    if m: K=m.group(1)
async def go():
    c=APIClient("192.168.1.2",6053,noise_psk=K)
    await c.connect(login=True)
    es,_=await c.list_entities_services()
    st={}
    def on(s): st[getattr(s,"key","?")]=getattr(s,"state",None)
    c.subscribe_states(on)
    await asyncio.sleep(6)
    di=await c.device_info()
    print("name",di.name,"fw",di.esphome_version,"built",di.compilation_time,"mac",di.mac_address)
    print("entities",len(es))
    for e in es: print(" ",type(e).__name__,e.object_id,"=",st.get(e.key))
    await c.disconnect()
asyncio.run(go())