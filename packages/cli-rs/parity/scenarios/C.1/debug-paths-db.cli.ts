// `debug paths db` with a relative `JOCODE_DB`, which resolves against the data directory.
import { defineCli } from "../../cli/run"

export default defineCli({
  args: ["debug", "paths", "db"],
  env: { JOCODE_DB: "../custom/./my.db" },
})
