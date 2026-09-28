import assert from 'node:assert/strict'
import { readAiChatStream } from '../src/api/ai/chatStream.js'

const encoder = new TextEncoder()
const events = [
  'event: started\ndata: {"runId":7,"conversationId":3}\n\n',
  'event: text_delta\ndata: {"text":"你"}\n\n',
  'event: text_delta\ndata: {"text":"好"}\n\n',
  'event: completed\ndata: {"type":"MESSAGE","message":"你好","runId":7}\n\n'
]
const bytes = encoder.encode(events.join(''))
const seen = []
let release
const wait = new Promise(resolve => { release = resolve })
const stream = new ReadableStream({
  async start(controller) {
    controller.enqueue(bytes.slice(0, 46))
    controller.enqueue(bytes.slice(46, 72))
    await wait
    for (let offset = 72; offset < bytes.length; offset += 3) {
      controller.enqueue(bytes.slice(offset, offset + 3))
    }
    controller.close()
  }
})
const resultPromise = readAiChatStream(new Response(stream), (event, data) => seen.push([event, data]))
await new Promise(resolve => setTimeout(resolve, 0))
assert.equal(seen[0][0], 'started', '完整响应到达前必须先收到启动事件')
release()
const result = await resultPromise
assert.deepEqual(seen.map(item => item[0]), ['started', 'text_delta', 'text_delta', 'completed'])
assert.equal(result.data.message, '你好')

const cut = new Response(new ReadableStream({
  start(controller) {
    controller.enqueue(encoder.encode('event: text_delta\ndata: {"text":"半截"}\n\n'))
    controller.close()
  }
}))
await assert.rejects(readAiChatStream(cut), /提前结束/)

const error = new Response(new ReadableStream({
  start(controller) {
    controller.enqueue(encoder.encode('event: error\ndata: {"message":"受控失败"}\n\n'))
    controller.close()
  }
}))
await assert.rejects(readAiChatStream(error), /受控失败/)
await assert.rejects(readAiChatStream(new Response(JSON.stringify({ code: 401 }), {
  headers: { 'content-type': 'application/json' }
})), /登录/)
console.log('AI_CHAT_STREAM_TEST_OK')
