// 逐行解析流式事件，允许网络分块落在任意 UTF-8 字符或事件边界。
export async function readAiChatStream(response, onEvent, signal) {
  if ((response.headers.get('content-type') || '').includes('application/json')) {
    const body = await response.json()
    throw new Error(body.code === 401
      ? '无效的会话，或者会话已过期，请重新登录。'
      : (body.msg || 'AI 请求失败'))
  }
  if (!response.ok) throw new Error(`AI 请求失败（${response.status}）`)
  if (!response.body) throw new Error('浏览器不支持流式响应')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let event = ''
  let dataLines = []
  let finalData
  const dispatch = () => {
    if (!dataLines.length) {
      event = ''
      return
    }
    const type = event || 'message'
    const data = JSON.parse(dataLines.join('\n'))
    dataLines = []
    event = ''
    onEvent?.(type, data)
    if (type === 'error') throw new Error(data.message || 'AI 请求失败')
    if (['completed', 'tool_call', 'run_state'].includes(type)) finalData = data
  }
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
      const { done, value } = await reader.read()
      if (done) break
      pending += decoder.decode(value, { stream: true })
      if (pending.length > 2 * 1024 * 1024) throw new Error('AI 流式事件超过大小限制')
      let index
      while ((index = pending.indexOf('\n')) !== -1) {
        const line = pending.slice(0, index).replace(/\r$/, '')
        pending = pending.slice(index + 1)
        if (!line) dispatch()
        else if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
      }
    }
    pending += decoder.decode()
    if (pending.trim()) {
      const line = pending.replace(/\r$/, '')
      if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }
    dispatch()
    if (!finalData) throw new Error('AI 流式连接提前结束')
    return { data: finalData }
  } finally {
    reader.releaseLock()
  }
}
