import { APPS, findApp } from './catalog.js';
import { appPageHeader, escape } from '../ui.js';
import { diary } from './diary/view.js';
import {diaryHeader} from './diary/cover/view.js';
import {diaryOwner} from './diary/cover/model.js';
import { music } from './music/view.js';
import { gallery } from './gallery/view.js';
import { presets } from './presets/view.js';
import { worldbook } from './worldbook/view.js';
import { archives } from './archives/view.js';
import { appearance } from './appearance/view.js';
import { ledgerBody } from './ledger/view.js';
import { memory } from '../views.js';
export { APPS, findApp };
const views={diary,music,gallery,presets,worldbook,archives,appearance,ledger:ledgerBody};
export function appView(id,state,ui) {
 const app=findApp(id);
 if(!app)return '';
 if(app.icon==='phone')return '<section class="desktop-app phone-app" data-app-page="app-phone"></section>';
 if(app.icon==='shopping')return '<section class="desktop-app takeaway-app shopping-app" data-app-page="app-shopping"></section>';
 if(app.icon==='takeaway')return '<section class="desktop-app takeaway-app" data-app-page="app-takeaway"></section>';
 if(app.icon==='forum')return '<section class="desktop-app forum-app" data-app-page="app-forum"></section>';
 if(app.icon==='memory')return memory(state);
 if(app.icon==='diary')return `<section class="desktop-app diary-app" data-app-page="${app.id}" data-diary-owner="${diaryOwner(ui?.owner)}" data-diary-screen="${['cover','entries','detail','compose'].includes(ui?.screen)?ui.screen:'entries'}">${diaryHeader(state,ui)}<div class="desktop-app-body">${diary(state,ui)}</div></section>`;
 if(['music','worldbook','presets','gallery','archives'].includes(app.icon))return `<section class="desktop-app ${app.icon}-app" data-app-page="${app.id}">${views[app.icon](state,ui)}</section>`;
 if(app.icon==='ledger')return `<section class="desktop-app ledger-app" data-app-page="${app.id}">${appPageHeader(app.name)}<div class="desktop-app-body">${views.ledger()}</div></section>`;
 return `<section class="desktop-app ${app.icon}-app" data-app-page="${app.id}">${appPageHeader(app.name)}${app.icon==='diary'?'':`<p class="desktop-app-intro">${escape(app.subtitle)}</p>`}<div class="desktop-app-body">${views[app.icon](state,ui)}</div></section>`;
}
