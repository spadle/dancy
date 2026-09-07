'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pendingInTail } = require('../src/providers/attention');
const { Registry, names } = require('../src/providers');
const lines = (...records) => records.map(r => JSON.stringify(r)).join('\n');
test('Claude tool approvals/questions require an unmatched tool id; plain answers stay idle', () => {
  const use = { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'AskUserQuestion' }] } };
  const result = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a' }] } };
  assert(pendingInTail('claude', lines(use)));
  assert(!pendingInTail('claude', lines(use, result)));
  assert(!pendingInTail('claude', lines({ type: 'assistant', message: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Finished.' }] } })));
  assert(!pendingInTail('claude', lines(use, { type: 'user', message: { content: 'Continue.' } })));
  assert(!pendingInTail('claude', '{truncated'));
});
test('Codex explicit user-input calls and approval events resolve; ordinary commands never count', () => {
  const call = { type: 'response_item', payload: { type: 'function_call', name: 'request_user_input', call_id: 'q' } };
  const output = { type: 'response_item', payload: { type: 'function_call_output', call_id: 'q' } };
  assert(pendingInTail('codex', lines(call)));
  assert(!pendingInTail('codex', lines(call, output)));
  assert(!pendingInTail('codex', lines({ type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec', call_id: 'normal' } })));
  assert(pendingInTail('codex', lines({ type: 'event_msg', payload: { type: 'exec_approval_request', request_id: 'r' } })));
  assert(!pendingInTail('codex', lines(call, { type: 'event_msg', payload: { type: 'user_message' } })));
});
test('needs-input waits five seconds, outranks working, clears on growth and dies normally', async () => {
  const record = { id: 'pending', provider: 'claude', projectName: 'alpha', lastActivityMs: 100000, size: 1, alive: true, pendingInput: true };
  const sources = Object.fromEntries(names.map(name => [name, { detect: async () => name === 'claude' ? [record] : [] }]));
  const registry = new Registry({ sources });
  assert.equal((await registry.poll({}, 104999))[0].state, 'working');
  assert.equal((await registry.poll({}, 105000))[0].state, 'needs-input');
  record.size++;
  assert.equal((await registry.poll({}, 106000))[0].state, 'working');
  record.pendingInput = false;
  assert.equal((await registry.poll({}, 112000))[0].state, 'working');
  record.alive = false;
  assert.equal((await registry.poll({}, 113000))[0].state, 'ended');
});
