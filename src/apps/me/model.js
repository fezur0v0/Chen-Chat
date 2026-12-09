const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
export const profileImage = value => typeof value === 'string' && value.length < 1200000
 && /^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(value) ? value : '';
export const PHOTO_SLOTS = 3;
export const OUTFIT_LIMIT = 40;
export const TAG_LIMIT = 6;
export const TAG_LENGTH = 14;
export const DEFAULT_USER_NAME = 'user';
export const HOME_PERSONA_ID = 'profile';
const PERSONA_LIMIT = 40;

export function normalizeMe(value) {
 const seen = new Set();
 const outfits = (Array.isArray(value?.outfits) ? value.outfits : []).slice(0, OUTFIT_LIMIT).flatMap(item => {
  const id = text(item?.id, 100), name = text(item?.name, 40), portrait = profileImage(item?.portrait);
  if (!id || !name || !portrait || seen.has(id)) return [];
  seen.add(id);
  return [{ id, name, portrait, description: text(item.description, 500) }];
 });
 const tags = Array.isArray(value?.tags) ? value.tags : [];
 const personaIds = new Set([HOME_PERSONA_ID]);
 const personas = (Array.isArray(value?.personas) ? value.personas : []).slice(0, PERSONA_LIMIT).flatMap(item => {
  const id = text(item?.id, 100), name = text(item?.name, 40);
  if (!id || !name || personaIds.has(id)) return [];
  personaIds.add(id);
  return [{ id, name, about: text(item.about, 4000), avatar: profileImage(item.avatar) }];
 });
 return {
  handle: text(value?.handle, 40).replace(/^@+/, ''),
  signature: text(value?.signature, 120),
  tags: [...new Set(tags.slice(0, 12).map(item => text(item, TAG_LENGTH)).filter(Boolean))].slice(0, TAG_LIMIT),
  about: text(value?.about, 4000),
  likes: text(value?.likes, 500),
  cover: profileImage(value?.cover),
  photos: Array.from({ length: PHOTO_SLOTS }, (_, index) => profileImage(value?.photos?.[index])),
  outfits,
  worn: seen.has(value?.worn) ? value.worn : '',
  personas,
  activePersona: personaIds.has(value?.activePersona) ? value.activePersona : HOME_PERSONA_ID,
 };
}

export function saveProfile(state, draft) {
 const name = text(draft.name, 40);
 if (!name) throw new Error('请填写昵称。');
 state.me = previewProfile(draft, state.me);
 state.home = { ...state.home, userName: name };
 state.appearance = { ...state.appearance, userAvatar: profileImage(draft.avatar) };
}

export function previewProfile(draft, existing = {}) {
 return normalizeMe({ ...existing, ...draft });
}

export function userPersonas(state, draft) {
 const me = state.me;
 const base = {
  id: HOME_PERSONA_ID,
  name: draft?.name || state.home?.userName || DEFAULT_USER_NAME,
  about: draft?.about ?? me?.about ?? '',
  signature: draft?.signature ?? me?.signature ?? '',
  avatar: draft?.avatar ?? state.appearance?.userAvatar ?? '',
 };
 return [base, ...(me?.personas || [])];
}

export function currentUserPersona(state) {
 const cards = userPersonas(state);
 return cards.find(card => card.id === state.me?.activePersona) || cards[0];
}

export function saveUserPersona(state, { id, name, about, avatar }) {
 const values = { name: text(name, 40), about: text(about, 4000) };
 if (!values.name) throw new Error('请填写人设名称。');
 if (id === HOME_PERSONA_ID) {
  state.home = { ...state.home, userName: values.name };
  state.me = { ...state.me, about: values.about };
  if (avatar !== undefined) state.appearance = { ...state.appearance, userAvatar: profileImage(avatar) };
  return id;
 }
 const personas = [...state.me.personas];
 const index = personas.findIndex(item => item.id === id);
 if (id && index < 0) throw new Error('这份人设已不存在。');
 if (!id && personas.length >= PERSONA_LIMIT) throw new Error(`最多添加 ${PERSONA_LIMIT} 份自定义人设。`);
 const persona = { id: id || crypto.randomUUID(), ...values, avatar: profileImage(avatar ?? personas[index]?.avatar) };
 if (index < 0) personas.unshift(persona);
 else personas[index] = persona;
 state.me = { ...state.me, personas };
 return persona.id;
}

export function selectUserPersona(state, id) {
 if (!userPersonas(state).some(card => card.id === id)) throw new Error('这份人设已不存在。');
 state.me = { ...state.me, activePersona: id };
}

export function saveOutfit(me, draft) {
 const name = text(draft.name, 40), portrait = profileImage(draft.portrait);
 if (!name || !portrait) throw new Error('请填写衣服名称并上传立绘。');
 const index = me.outfits.findIndex(item => item.id === draft.id);
 if (draft.id && index < 0) throw new Error('这套衣服已不存在。');
 if (index < 0 && me.outfits.length >= OUTFIT_LIMIT) throw new Error(`最多保存 ${OUTFIT_LIMIT} 套衣服。`);
 const entry = { id: draft.id || crypto.randomUUID(), name, portrait, description: text(draft.description, 500) };
 const outfits = [...me.outfits];
 if (index < 0) outfits.unshift(entry);
 else outfits[index] = entry;
 return { ...me, outfits };
}
