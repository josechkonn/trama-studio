import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CodexRpc, isCodexModel, listCodexModels, registerCodexRoutes, runCodexSession } from '../resources/motor/codex-engine.mjs';

const catalog = { id: 'test', model: 'test-model', displayName: 'Test model', defaultReasoningEffort: 'high', supportedReasoningEfforts: [{reasoningEffort:'high',description:'High'},{reasoningEffort:'xhigh',description:'Extra'}], inputModalities:['text','image'] };
class FakeRpc {
  constructor(mode = 'success') { this.mode=mode; this.ready=Promise.resolve(); this.listeners=new Set(); this.calls=[]; this.closed=false; }
  emit(method,params) { for (const listener of this.listeners) listener(method,params); }
  close() { this.closed=true; }
  async request(method,params={}) {
    this.calls.push({method,params});
    if(method==='account/read') return {account:{type:this.mode==='api'?'apiKey':'chatgpt',planType:'plus'}};
    if(method==='model/list') return {data:[catalog],nextCursor:null};
    if(method==='account/rateLimits/read') {
      if(this.mode==='limits-error') throw new Error('Límites no disponibles');
      return {rateLimits:{primary:{usedPercent:37,windowDurationMins:300,resetsAt:123}}};
    }
    if(method==='thread/start') return {thread:{id:'thread'}};
    if(method==='turn/start') {
      if(this.mode!=='wait') setImmediate(()=>{
        if(this.mode==='disconnect') return this.emit('connection/closed',{error:'lost connection'});
        this.emit('item/agentMessage/delta',{threadId:'other',itemId:'a',delta:'wrong'});
        this.emit('item/agentMessage/delta',{threadId:'thread',itemId:'a',delta:'hello'});
        this.emit('item/completed',{threadId:'thread',item:{type:'agentMessage',id:'a',text:'hello world'}});
        this.emit('thread/tokenUsage/updated',{threadId:'thread',tokenUsage:{total:{inputTokens:12,outputTokens:3,totalTokens:15},last:{totalTokens:15},modelContextWindow:100}});
        this.emit('turn/completed',{threadId:'thread',turn:{status:this.mode==='quota'?'failed':'completed',error:this.mode==='quota'?{message:'Quota exceeded'}:null}});
      });
      return {turn:{id:'turn'}};
    }
    if(method==='account/login/start') return {loginId:'login',authUrl:'https://auth.openai.com/example'};
    return {};
  }
}
const run = (rpc, extra={}) => runCodexSession({cwd:'/tmp',model:'codex:test-model',effort:'xhigh',userPrompt:'test',createRpc:()=>rpc,...extra});

function correctionRpc(secondTurn) {
  const rpc = new FakeRpc('wait');
  const request = rpc.request.bind(rpc);
  let turns = 0;
  rpc.request = async (method, params) => {
    const result = await request(method, params);
    if (method === 'turn/start') {
      const id = `turn-${++turns}`;
      setImmediate(() => {
        if (id === 'turn-2') return secondTurn(rpc, id);
        rpc.emit('item/completed', { threadId: 'thread', item: { type: 'agentMessage', id: 'first', text: 'invalid' } });
        rpc.emit('turn/completed', { threadId: 'thread', turn: { id, status: 'completed' } });
      });
      return { turn: { id } };
    }
    return result;
  };
  return rpc;
}

test('repairs invalid output once in the same thread without retaining rejected text', async () => {
  const rpc = correctionRpc((rpc, id) => {
    rpc.emit('item/completed', { threadId: 'thread', item: { type: 'agentMessage', id: 'second', text: 'valid' } });
    rpc.emit('turn/completed', { threadId: 'thread', turn: { id, status: 'completed' } });
  });
  const result = await run(rpc, { validateResponse: text => text === 'valid' });
  assert.equal(result.chatText, 'valid');
  assert.equal(rpc.calls.filter(c => c.method === 'thread/start').length, 1);
  const turns = rpc.calls.filter(c => c.method === 'turn/start');
  assert.equal(turns.length, 2);
  assert.equal(turns[1].params.threadId, 'thread');
  assert.match(turns[1].params.input[0].text, /formato/);
  assert.equal(rpc.closed, true);
});

test('keeps valid and unvalidated output single-turn and caps invalid output at two turns', async () => {
  for (const validateResponse of [undefined, text => text === 'hello world', () => false]) {
    const rpc = new FakeRpc();
    const result = run(rpc, { validateResponse });
    const invalid = validateResponse && !validateResponse('hello world');
    if (invalid) await assert.rejects(result, /formato/);
    else assert.equal((await result).chatText, 'hello world');
    assert.equal(rpc.calls.filter(c => c.method === 'turn/start').length, invalid ? 2 : 1);
  }
});

test('propagates repair failure and disconnection', async () => {
  for (const method of ['turn/completed', 'connection/closed']) {
    const rpc = correctionRpc((rpc, id) => rpc.emit(method, {
      threadId: 'thread', error: 'repair disconnected', turn: { id, status: 'failed', error: { message: 'repair failed' } }
    }));
    await assert.rejects(run(rpc, { validateResponse: () => false }), /repair/);
    assert.equal(rpc.closed, true);
  }
});

test('steers and interrupts the correction turn', async () => {
  const controller = new AbortController();
  let session;
  const rpc = correctionRpc(() => { void session.steer('adjust'); controller.abort(); });
  await assert.rejects(run(rpc, { validateResponse: () => false, signal: controller.signal, onReady: value => { session = value; } }), /cancelado/);
  assert.equal(rpc.calls.find(c => c.method === 'turn/steer').params.expectedTurnId, 'turn-2');
  assert.equal(rpc.calls.find(c => c.method === 'turn/interrupt').params.turnId, 'turn-2');
  assert.equal(rpc.closed, true);
});

test('provider prefix separates Codex from GPT-OSS / Antigravity',()=>{
  assert.equal(isCodexModel('codex:test-model'),true);
  assert.equal(isCodexModel('gpt-oss-120b'),false);
});
test('paginates the account catalog and omits hidden models',async()=>{
  const rpc=new FakeRpc();
  rpc.request=async(method,params)=>params.cursor?{data:[{...catalog,model:'second'}]}:{data:[catalog,{...catalog,hidden:true}],nextCursor:'next'};
  const models=await listCodexModels(rpc);
  assert.deepEqual(models.map(m=>m.id),['codex:test-model','codex:second']);
});
test('routes exact model and reasoning, streams isolated events and real tokens',async()=>{
  const rpc=new FakeRpc();const events=[];
  const result=await run(rpc,{onEvent:event=>events.push(event),images:['/tmp/image.png']});
  assert.equal(result.chatText,'hello world');
  assert.deepEqual(result.tokens,{in:12,out:3,total:15});
  assert.equal(events.filter(e=>e.type==='text_delta').length,1);
  const start=rpc.calls.find(c=>c.method==='thread/start').params;
  assert.equal(start.model,'test-model');assert.equal(start.sandbox,'workspace-write');assert.equal(start.approvalPolicy,'never');
  assert.equal(start.config?.web_search,'live');
  assert.deepEqual(start.config?.sandbox_workspace_write,{network_access:true});
  const turn=rpc.calls.find(c=>c.method==='turn/start').params;
  assert.equal(turn.effort,'xhigh');assert.deepEqual(turn.input[0].text_elements,[]);
  assert.equal(turn.input[1].type,'localImage');assert.equal(rpc.closed,true);
});
test('pre-approves TRAMA MCP servers and surfaces MCP tool errors',async()=>{
  const rpc=new FakeRpc();const events=[];
  const origRequest=rpc.request.bind(rpc);
  rpc.request=async(method,params)=>{
    if(method==='turn/start'){
      rpc.emit('item/started',{threadId:'thread',item:{type:'mcpToolCall',id:'mcp-1',tool:'analizar_cuenta_tiktok',arguments:{sincronizar:true}}});
      rpc.emit('item/completed',{threadId:'thread',item:{type:'mcpToolCall',id:'mcp-1',tool:'analizar_cuenta_tiktok',result:null,error:{message:'timeout'}}});
    }
    return origRequest(method,params);
  };
  await run(rpc,{
    onEvent:event=>events.push(event),
    mcpExtra:[{name:'creador-trama',command:'node',args:['/tmp/creador-mcp.mjs'],env:{TRAMA_PROYECTO:'/tmp'}}]
  });
  const start=rpc.calls.find(c=>c.method==='thread/start').params;
  assert.equal(start.config.mcp_servers['creador-trama'].default_tools_approval_mode,'approve');
  assert.deepEqual(start.config.sandbox_workspace_write,{network_access:true});
  const mcpDone=events.find(e=>e.type==='tool_complete'&&e.toolId==='mcp-1');
  assert.ok(mcpDone && mcpDone.output.includes('timeout'));
});
test('unsupported effort uses catalog default, never invents capacity',async()=>{
  const rpc=new FakeRpc();await run(rpc,{effort:'impossible'});
  assert.equal(rpc.calls.find(c=>c.method==='turn/start').params.effort,'high');
});
test('rejects stale models and API-key sessions before inference',async()=>{
  for(const [rpc,extra,pattern] of [[new FakeRpc(),{model:'codex:unavailable'},/catálogo/],[new FakeRpc('api'),{},/Conecta/]]){
    await assert.rejects(run(rpc,extra),pattern);
    assert.equal(rpc.calls.some(c=>c.method==='turn/start'),false);assert.equal(rpc.closed,true);
  }
});
test('propagates quota errors and unexpected disconnects; validates output',async()=>{
  await assert.rejects(run(new FakeRpc('quota')),/Quota exceeded/);
  await assert.rejects(run(new FakeRpc('disconnect')),/lost connection/);
  await assert.rejects(run(new FakeRpc(),{validateResponse:()=>false}),/formato/);
});
test('steering addresses active turn and stop interrupts it',async()=>{
  const rpc=new FakeRpc('wait');const controller=new AbortController();
  const result=run(rpc,{signal:controller.signal,onReady:async session=>{await session.steer('correction');controller.abort();}});
  await assert.rejects(result,/cancelado/);
  assert.deepEqual(rpc.calls.find(c=>c.method==='turn/steer').params,{threadId:'thread',expectedTurnId:'turn',input:[{type:'text',text:'correction',text_elements:[]}]});
  assert.equal(rpc.calls.some(c=>c.method==='turn/interrupt'),true);assert.equal(rpc.closed,true);
});
test('status keeps unknown limits unknown, login lifecycle does not expose credentials',async()=>{
  const routes=new Map();const app={get:(path,fn)=>routes.set(path,fn),post:(path,fn)=>routes.set(path,fn)};
  const rpc=new FakeRpc('limits-error');const connection=registerCodexRoutes(app,{createRpc:()=>rpc});
  const invoke=async(path)=>{let body;await routes.get(path)({}, {json:value=>{body=value;},status(){return this;}});return body;};
  const status=await invoke('/api/codex/status');
  assert.equal(status.success,true);assert.equal(status.limits,null);assert.match(status.limitsError,/no disponibles/);
  const login=await invoke('/api/codex/login');assert.equal(login.login.loginId,'login');
  rpc.emit('account/login/completed',{success:false,error:'Cancelled'});
  const after=await invoke('/api/codex/status');assert.equal(after.login,null);assert.equal(after.loginError,'Cancelled');
  connection.close();assert.equal(rpc.closed,true);
});
test('stdio handshake, request errors, permission denial and process exit',{ skip: process.platform === 'win32' && 'the fake codex is a #!/usr/bin/env node script, which Windows cannot spawn' },async()=>{
  const dir=await mkdtemp(join(tmpdir(),'focal-codex-test-'));const script=join(dir,'fake-codex');
  await writeFile(script,`#!/usr/bin/env node
const rl=require('node:readline').createInterface({input:process.stdin});
const send=m=>process.stdout.write(JSON.stringify(m)+'\\n');
let ready=false;
rl.on('line',line=>{const m=JSON.parse(line);
 if(m.method==='initialize')send({id:m.id,result:{}});
 else if(m.method==='initialized')ready=true;
 else if(m.method==='ready')send({id:m.id,result:{ready}});
 else if(m.method==='fail')send({id:m.id,error:{message:'expected failure'}});
 else if(m.method==='approval'){send({id:999,method:'item/commandExecution/requestApproval',params:{}});send({id:m.id,result:{}});}
 else if(m.id===999)send({method:'approvalResult',params:m.result});
 else if(m.method==='exit')process.exit(1);
});
`);await chmod(script,0o755);
  const rpc=new CodexRpc(script);
  try{
    await rpc.ready;assert.deepEqual(await rpc.request('ready'),{ready:true});
    await assert.rejects(rpc.request('fail'),/expected failure/);
    const approval=new Promise(resolve=>rpc.listeners.add((method,params)=>{if(method==='approvalResult')resolve(params);}));
    await rpc.request('approval');assert.deepEqual(await approval,{decision:'decline'});
    await assert.rejects(rpc.request('exit'),/cerró/);
  }finally{rpc.close();await rm(dir,{recursive:true,force:true});}
});

test('steers graceful wrap-up at maxTurns and hard-interrupts if tool calls keep running past grace budget', async () => {
  const rpc = new FakeRpc('wait');
  const origReq = rpc.request.bind(rpc);
  rpc.request = async (method, params) => {
    const res = await origReq(method, params);
    if (method === 'turn/start') {
      setImmediate(() => {
        rpc.emit('turn/started', { threadId: 'thread', turn: { id: 'turn' } });
        for (let i = 1; i <= 3; i++) {
          rpc.emit('item/started', { threadId: 'thread', item: { id: `c${i}`, type: 'commandExecution', command: 'echo hi' } });
        }
        // Simulate runaway continuing 10 more tool calls past maxTurns
        for (let i = 4; i <= 13; i++) {
          rpc.emit('item/started', { threadId: 'thread', item: { id: `c${i}`, type: 'commandExecution', command: 'echo loop' } });
        }
        rpc.emit('item/completed', { threadId: 'thread', item: { type: 'agentMessage', id: 'm1', text: 'wrapped' } });
        rpc.emit('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } });
      });
    }
    return res;
  };
  const result = await run(rpc, { maxTurns: 3 });
  assert.equal(result.chatText, 'wrapped');
  const steers = rpc.calls.filter(c => c.method === 'turn/steer');
  assert.equal(steers.length, 1);
  assert.match(steers[0].params.input[0].text, /límite de pasos/i);
  const interrupts = rpc.calls.filter(c => c.method === 'turn/interrupt');
  assert.equal(interrupts.length, 1);
});

test('Codex installed with npm is found on Windows, where its folder only has a .cmd', async () => {
  const { findCodexBinary } = await import('../resources/motor/codex-engine.mjs');
  const dentro = 'node_modules\\@openai\\codex-win32-x64\\vendor\\x86_64-pc-windows-msvc\\bin\\codex.exe';
  const npm = 'C:\\Users\\ana\\AppData\\Roaming\\npm';
  const busca = (env, ...hay) => findCodexBinary({ platform: 'win32', arch: 'x64', env, existe: (r) => hay.includes(r) });
  const anidado = `${npm}\\node_modules\\@openai\\codex\\${dentro}`;
  assert.equal(busca({ PATH: `C:\\Windows;${npm}` }, anidado), anidado);
  assert.equal(busca({ PATH: 'C:\\Windows', APPDATA: 'C:\\Users\\ana\\AppData\\Roaming' }, anidado), anidado, 'just installed: the PATH of the open app does not have it yet');
  assert.equal(busca({ PATH: npm }, `${npm}\\${dentro}`), `${npm}\\${dentro}`, 'flat install');
  assert.equal(busca({ PATH: 'D:\\codex' }, 'D:\\codex\\codex.exe', anidado), 'D:\\codex\\codex.exe', 'the program itself goes first, as before');
  assert.equal(busca({ PATH: npm }), null);
});
