import { loadOpenCodingClawConfig } from "./shared/config.js"

const config = loadOpenCodingClawConfig(process.cwd())
console.log(JSON.stringify(config, null, 2))
