#!/usr/bin/env node
/**
 * 给已经装过 dsh-whale-widget 的机器套上 OpenCode Go 预设。
 *
 * - .dshw-api.json：有就保留其他模型，只追加缺失的 opencode_go 模型；没有就创建。
 * - .dshw-bubble.json：默认用预设替换（先备份旧文件）；传 --keep-bubble 保留现有气泡。
 * - 传 --dry-run 只预览，不写任何文件。
 * - 数据目录：$DSH_HOME，默认 ~/.dsh（Windows 即 %USERPROFILE%\.dsh）。
 *
 * 用法：node scripts/apply-opencode-go-preset.mjs
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const apiPath = path.join(home, '.dshw-api.json')
const bubblePath = path.join(home, '.dshw-bubble.json')
const args = new Set(process.argv.slice(2))
const dryRun = args.has('--dry-run')
const keepBubble = args.has('--keep-bubble')

const presetDir = path.join(repoRoot, 'presets', 'opencode-go')
const readUtf8 = (file) => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
const apiPreset = JSON.parse(readUtf8(path.join(presetDir, 'api.json')))
const bubblePreset = JSON.parse(readUtf8(path.join(presetDir, 'bubble.json')))
const apiText = (preset) => JSON.stringify(preset, null, 2)
const bubbleText = (preset) => JSON.stringify(preset, null, 2)

console.log(`DSH_HOME = ${home}`)

// —— 模型注册表 ——
let api
let apiChanged = false
if (fs.existsSync(apiPath)) {
  let parsed
  try {
    parsed = JSON.parse(readUtf8(apiPath))
  } catch (err) {
    console.error(`错误：${apiPath} 不是合法 JSON，未改动任何文件。`)
    process.exit(1)
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.models)) {
    console.error(`错误：${apiPath} 缺少 models 数组，未改动任何文件。`)
    process.exit(1)
  }
  api = parsed
  if (!api.usage || typeof api.usage !== 'object') api.usage = {}
  const has = api.models.some((m) => m && (m.id === 'opencode_go' || m.provider === 'opencode_go'))
  if (has) {
    console.log('模型注册表里已有 OpenCode Go，保留原样。')
  } else {
    api.models.push({ ...apiPreset.models[0], createdAt: Date.now() })
    apiChanged = true
    console.log('已在现有模型注册表中追加 OpenCode Go（原有模型保留）。')
  }
} else {
  api = JSON.parse(JSON.stringify(apiPreset))
  api.models = api.models.map((m) => ({ ...m, createdAt: Date.now() }))
  apiChanged = true
  console.log('未找到 .dshw-api.json，将创建 OpenCode Go 模型。')
}
if (apiChanged && !dryRun) {
  fs.mkdirSync(home, { recursive: true })
  fs.writeFileSync(apiPath, apiText(api), 'utf8')
}

// —— 泡泡配置 ——
if (keepBubble) {
  console.log('--keep-bubble：保留现有气泡配置（不写 .dshw-bubble.json）。')
} else if (fs.existsSync(bubblePath)) {
  const existing = readUtf8(bubblePath)
  const wanted = bubbleText(bubblePreset)
  let same = false
  try {
    same = JSON.stringify(JSON.parse(existing)) === JSON.stringify(bubblePreset)
  } catch (err) {
    same = false
  }
  if (same) {
    console.log('气泡配置已经是 OpenCode Go 预设，跳过。')
  } else if (dryRun) {
    console.log(`[dry-run] 会先备份 ${bubblePath}，再写入 OpenCode Go 气泡预设。`)
  } else {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backup = `${bubblePath}.bak-${stamp}`
    fs.copyFileSync(bubblePath, backup)
    fs.writeFileSync(bubblePath, wanted, 'utf8')
    console.log(`已把旧气泡备份为 ${backup}，并写入 OpenCode Go 气泡预设。`)
  }
} else if (dryRun) {
  console.log('[dry-run] 会创建 .dshw-bubble.json（OpenCode Go 气泡预设）。')
} else {
  fs.mkdirSync(home, { recursive: true })
  fs.writeFileSync(bubblePath, bubbleText(bubblePreset), 'utf8')
  console.log('未找到 .dshw-bubble.json，已创建 OpenCode Go 气泡预设。')
}

if (dryRun) console.log('dry-run：没有写入任何文件。')
else console.log('完成。刷新 DSH 页面即可看到 OpenCode Go 剩余额度（改插件代码才需要重启 dsh web）。')
