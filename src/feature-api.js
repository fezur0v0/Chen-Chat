import {escape} from './ui.js';
import {apiSelect} from './provider.js';

export const featureApis={
 'image-settings':{label:'图片模型',placeholder:'填写生图模型 ID'},
 'embedding-settings':{label:'Embedding 模型',placeholder:'填写向量模型 ID'},
};

export function featureApiSelection(value){
 return {
  presetId:typeof value?.presetId==='string'?value.presetId.slice(0,100):'',
  model:typeof value?.model==='string'?value.model.trim().slice(0,200):'',
 };
}

export function featureApiForm(kind,value,presets){
 const {presetId,model}=featureApiSelection(value);
 const selected=presets.find(preset=>preset.id===presetId);
 const {label,placeholder}=featureApis[kind];
 const options=[{value:'',label:'请选择已有预设'},...presets.map(preset=>({value:preset.id,label:preset.name}))];
 if(presetId&&!selected)options.push({value:presetId,label:'原预设不在此设备'});
 return `<form data-feature-api="${kind}">
  ${apiSelect('API 预设',options,presetId,'name="presetId"')}
  <label class="field"><span>${label}</span><input name="model" list="feature-api-models" maxlength="200" value="${escape(model)}" placeholder="${placeholder}"></label>
  <datalist id="feature-api-models">${(selected?.models||[]).map(id=>`<option value="${escape(id)}"></option>`).join('')}</datalist>
  <div class="feature-api-actions"><button type="button" data-action="configure-model">管理 API 预设</button><button type="submit" class="primary">保存</button></div>
  <p class="hint">复用所选预设的地址和密钥。请填写服务商支持的模型 ID。</p>
  <p class="hint">当前可保存配置，功能调用尚未接通。</p>
 </form>`;
}
