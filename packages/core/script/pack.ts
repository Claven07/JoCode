#!/usr/bin/env bun
import path from "node:path"
import { modelsCatalog } from "@jocode/script/notices"
import { pack } from "@jocode/script/pack"

await pack(path.resolve(import.meta.dir, ".."), { types: "./dist/types/", components: [modelsCatalog] })
