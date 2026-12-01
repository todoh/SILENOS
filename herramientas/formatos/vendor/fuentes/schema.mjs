import Ajv07 from "ajv";
import Ajv2019 from "ajv/dist/2019.js";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
globalThis.DSchema={
  validator(draft,formats){
    const Type=draft==="Draft-07"?Ajv07:draft==="2019-09"?Ajv2019:Ajv2020;
    const ajv=new Type({allErrors:true,strict:false,validateFormats:formats,ownProperties:true,logger:false});
    if(formats)addFormats(ajv);
    return ajv;
  }
};
