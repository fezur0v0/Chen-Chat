export const MAX_CHARACTERS = 40;
const DEFAULT_ID = 'persona-default';
const clip = (value, fallback = '', max = 12000) => typeof value === 'string' ? value.slice(0, max) : fallback;
const validImage = value => typeof value === 'string' && value.length < 1200000 && /^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(value) ? value : '';

export function normalizeCharacters(items) {
 const seen = new Set();
 return (Array.isArray(items) ? items : []).slice(0, MAX_CHARACTERS).flatMap(raw => {
  if (!raw || typeof raw !== 'object') return [];
  const id = clip(raw.id, '', 100).trim();
  if (!id || seen.has(id)) return [];
  seen.add(id);
  return [{
   id,
   name: clip(raw.name, '', 40).trim() || '未命名',
   gender: clip(raw.gender, '', 24).trim(),
   nickname: clip(raw.nickname, '', 40).trim(),
   birthday: clip(raw.birthday, '', 30).trim(),
   prompt: clip(raw.prompt, '', 12000),
   avatar: validImage(raw.avatar),
   portrait: validImage(raw.portrait),
   voiceId: clip(raw.voiceId, '', 200),
   created: Number.isFinite(raw.created) ? raw.created : Date.now(),
  }];
 });
}

export function starterCharacter(state) {
 return {
  id: DEFAULT_ID,
  name: clip(state.persona?.name, '尘', 40).trim() || '尘',
  gender: clip(state.persona?.gender, '', 24).trim(),
  nickname: clip(state.persona?.nickname, '', 40).trim(),
  birthday: clip(state.persona?.birthday, '', 30).trim(),
  prompt: clip(state.persona?.prompt, '', 12000),
  avatar: validImage(state.appearance?.aiAvatar),
  portrait: '',
  voiceId: clip(state.persona?.voiceId, '', 200),
  created: 0,
 };
}

export function characterCards(state) {
 return state.characters?.length ? state.characters : [starterCharacter(state)];
}

export function activeCharacterId(state) {
 if (!state.characters?.length) return DEFAULT_ID;
 return state.characters.some(card => card.id === state.activeCharacter)
  ? state.activeCharacter
  : state.characters[0].id;
}

function ensureMaterialized(state) {
 if (!Array.isArray(state.characters) || !state.characters.length) {
  const initial = { ...starterCharacter(state), id: crypto.randomUUID(), created: Date.now() };
  state.characters = [initial];
  state.activeCharacter = initial.id;
  return initial.id;
 }
 return '';
}

export function applyCharacterToGlobal(state, card) {
 state.activeCharacter = card.id;
 state.persona = {
  name: card.name,
  prompt: card.prompt,
  voiceId: card.voiceId || state.persona?.voiceId || '',
  ...(card.gender ? { gender: card.gender } : {}),
  ...(card.nickname ? { nickname: card.nickname } : {}),
  ...(card.birthday ? { birthday: card.birthday } : {}),
 };
 state.appearance.aiAvatar = card.avatar || '';
}

export function syncGlobalToActiveCharacter(state) {
 if (!state.characters?.length) return;
 const id = activeCharacterId(state);
 const card = state.characters.find(item => item.id === id);
 if (!card) return;
 card.name = clip(state.persona?.name, card.name, 40).trim() || card.name;
 card.prompt = clip(state.persona?.prompt, '', 12000);
 card.voiceId = clip(state.persona?.voiceId, '', 200);
 card.avatar = validImage(state.appearance?.aiAvatar);
}

export function selectCharacterCard(state, id) {
 if (id === DEFAULT_ID && !state.characters?.length) return starterCharacter(state);
 const card = (state.characters || []).find(item => item.id === id);
 if (!card) throw new Error('找不到这张角色卡。');
 applyCharacterToGlobal(state, card);
 return card;
}

export function saveCharacterCard(state, input) {
 const name = clip(input.name, '', 40).trim();
 if (!name) throw new Error('请填写角色名字。');
 const promotedId = ensureMaterialized(state);
 const targetId = input.id === DEFAULT_ID ? promotedId : clip(input.id, '', 100);
 const existing = targetId ? state.characters.find(item => item.id === targetId) : null;
 if (targetId && !existing) throw new Error('这张角色卡已不存在。');
 if (!existing && state.characters.length >= MAX_CHARACTERS) {
  throw new Error(`最多保存 ${MAX_CHARACTERS} 张角色卡。`);
 }
 const card = {
  id: existing?.id || crypto.randomUUID(),
  name,
  gender: clip(input.gender, '', 24).trim(),
  nickname: clip(input.nickname, '', 40).trim(),
  birthday: clip(input.birthday, '', 30).trim(),
  prompt: clip(input.prompt, '', 12000),
  avatar: validImage(input.avatar),
  portrait: validImage(input.portrait),
  voiceId: existing?.voiceId || (!existing && input.makeActive ? clip(state.persona?.voiceId, '', 200) : ''),
  created: existing?.created || Date.now(),
 };
 if (existing) state.characters[state.characters.indexOf(existing)] = card;
 else state.characters.unshift(card);
 if (input.makeActive || state.characters.length === 1 || activeCharacterId(state) === card.id) {
  applyCharacterToGlobal(state, card);
 }
 return card;
}

export function deleteCharacterCard(state, id) {
 const cards = characterCards(state);
 if (cards.length <= 1) throw new Error('至少保留一张角色卡。');
 const index = state.characters.findIndex(item => item.id === id);
 if (index < 0) throw new Error('找不到这张角色卡。');
 const wasActive = activeCharacterId(state) === id;
 state.characters.splice(index, 1);
 if (wasActive && state.characters[0]) applyCharacterToGlobal(state, state.characters[0]);
}
