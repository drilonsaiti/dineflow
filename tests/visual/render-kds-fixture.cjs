// Render the production board with deterministic service data for manual display checks.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '../..');
const frontend = path.join(root, 'frontend');
const app = Module.createRequire(path.join(frontend, 'package.json'));
const backend = Module.createRequire(path.join(root, 'backend/package.json'));
backend('ts-node').register({
    transpileOnly: true, skipProject: true,
    compilerOptions: {jsx:'react-jsx', module:'CommonJS', moduleResolution:'node', esModuleInterop:true},
});
const resolve = Module._resolveFilename;
Module._resolveFilename = function(request, ...args) {
    return resolve.call(this, request.startsWith('@/') ? path.join(frontend, request.slice(2)) : request, ...args);
};
const React = app('react');
const {renderToStaticMarkup} = app('react-dom/server');
const {TicketBoard} = app('./components/TicketBoard.tsx');
const now = Date.parse('2026-12-10T12:30:00Z');
const dishes = [
    ['Masala dosa','2 pcs','Vegetarian'], ['Tandoori chicken','Half portion','Non-vegetarian'],
    ['Mint lemonade','Less ice',''], ['Coconut rice','','Vegan'],
    ['Roasted cauliflower with tahini, pomegranate and toasted pumpkin seeds','','Vegan'],
    ['Filter coffee','Oat milk',''], ['Lamb biryani','','Non-vegetarian'], ['Cucumber raita','','Vegetarian']
];
const orders = Array.from({length:24}, (_, index) => {
    const ready=index%5===1;
    const createdAt=new Date(now-(20*60-index*43)*1000).toISOString();
    const items=Array.from({length:[2,3,3,1][index%4]},(_,j)=>{
        const [name,variant,tag]=dishes[(index+j)%dishes.length];
        return {id:'line-'+j,courseNumber:1,itemName:name,quantity:j===0&&index%3===0?2:1,
            note:index===0&&j===0?'Chutney on the side':null,completedAt:ready||j===1&&index%3===0?createdAt:null,
            menuItem:{name,tags:tag?[{tag:{kind:'dietary',label:tag}}]:[]},modifiers:variant?[{optionName:variant}]:[]};
    });
    const table=String(12+index%11);
    return {id:'ticket-'+index,dailyNumber:822+index,version:2,status:ready?'READY':'PREPARING',
        createdAt,tableId:table,table:{label:'Table '+table},businessDate:'2026-12-10',
        placedBy:index%3?{fullName:['Mira','Alex','Drita'][index%3]}:null,items,
        orderType:['Dine in','Dine in','Pick up','Dine in','Delivery','Online'][index%6],
        note:null,currency:'EUR',totalCents:1250,customerName:null,firedCourseNumbers:[]};
}).map(order=>({...order,table:order.orderType==='Dine in'?order.table:null}));
const board=renderToStaticMarkup(React.createElement(TicketBoard,{
    orders,venueId:'fixture',now,threshold:15,timezone:'UTC',online:true,loading:false,failed:false,
    station:'',setStation(){},refresh(){},actions:{role:'MANAGER',claimed:[],pending:[],error:'',act:async()=>{}}
}));
const reset='*{box-sizing:border-box}body{margin:0;background:#f3f5f3}button,summary,a{color:inherit}button{background:transparent;border:none}h1,h2,p{margin:0}a{text-decoration:none}svg{display:block}';
const css=fs.readFileSync(path.join(frontend,'app/kds.css'),'utf8');
const target=process.argv[2];
if (!target) throw new Error('Pass an output HTML path.');
fs.writeFileSync(target,'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DineFlow kitchen display fixture</title><style>'+reset+css+'</style></head><body>'+board+'</body></html>');
