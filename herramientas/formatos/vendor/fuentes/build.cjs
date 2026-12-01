"use strict";

const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

async function build(){
  for(const name of ["yaml","schema"]){
    await esbuild.build({
      absWorkingDir:__dirname,
      entryPoints:[path.join(__dirname,name+".mjs")],
      outfile:path.join(__dirname,"..",name+".js"),
      bundle:true,
      platform:"browser",
      target:"es2020",
      minify:true,
      legalComments:"eof"
    });
  }
  fs.copyFileSync(require.resolve("exceljs/dist/exceljs.min.js"),path.join(__dirname,"..","exceljs.min.js"));
}
build().catch(error=>{console.error(error);process.exitCode=1;});
