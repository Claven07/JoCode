#!/usr/bin/env bun
import path from "node:path"
import { uiAssets } from "@jocode/script/notices"
import { pack } from "@jocode/script/pack"

await pack(path.resolve(import.meta.dir, ".."), { source: true, components: uiAssets })
