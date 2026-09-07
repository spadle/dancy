'use strict';
const fs = require('node:fs/promises');
const config = require('./config');
const requests = new Set(['request_user_input', 'request_user_input_async', 'ask_user_question']);
const requestEvents = new Set(['request_user_input', 'user_input_request', 'tool_user_input_request',
  'approval_request', 'exec_approval_request', 'apply_patch_approval_request',
  'item/commandExecution/requestApproval', 'item/fileChange/requestApproval', 'item/tool/requestUserInput']);
const responseEvents = new Set(['user_input_response', 'tool_user_input_response', 'approval_response',
  'exec_approval_response', 'apply_patch_approval_response']);
function pendingInTail(provider, text) {
  const pending = new Set();
  for (const line of text.split('\n')) {
    let record; try { record = JSON.parse(line); } catch { continue; }
    if (provider === 'claude') {
      const message = record.message || {};
      if (record.type === 'user' && typeof message.content === 'string') pending.clear();
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block.type === 'tool_use' && block.id) pending.add(block.id);
        if (block.type === 'tool_result' && block.tool_use_id) pending.delete(block.tool_use_id);
      }
      // A completed plain answer is ordinary idle, never an attention request.
      if (record.type === 'assistant' && message.stop_reason === 'end_turn' &&
        !(Array.isArray(message.content) && message.content.some(b => b.type === 'tool_use'))) pending.clear();
    } else if (provider === 'codex') {
      const payload = record.payload || record.params || record;
      const type = payload.type || record.method;
      const id = payload.call_id || payload.request_id || payload.id || record.id || 'explicit-request';
      const name = String(payload.name || '').split('.').pop();
      if (requestEvents.has(type) || (['function_call', 'custom_tool_call'].includes(type) && requests.has(name))) pending.add(id);
      if (['function_call_output', 'custom_tool_call_output'].includes(type) || responseEvents.has(type)) pending.delete(id);
      if (['user_message', 'turn_aborted', 'task_complete'].includes(type) || (type === 'message' && payload.role === 'user')) pending.clear();
    }
  }
  return pending.size > 0;
}
async function tail(file, size) {
  let handle;
  try {
    handle = await fs.open(file, 'r');
    const length = Math.min(size, config.tailBytes), buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, Math.max(0, size - length));
    const value = buffer.toString('utf8', 0, bytesRead);
    // Discard a partial leading record. Parse failures at the trailing edge are also harmless.
    return size > length ? value.slice(value.indexOf('\n') + 1) : value;
  } catch { return ''; } finally { await handle?.close(); }
}
module.exports = { pendingInTail, tail };
