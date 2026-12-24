// Builds vendor/three.js (three, its loaders, three.quarks) and vendor/basis.js (the texture unpacker) as plain scripts, so the game still plays from a file.
// Usage: in a folder with three@0.186.1, three.quarks@0.18.0, esbuild installed: node vendor.mjs <that folder> <game folder>
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const [,, lib, game] = process.argv, req = createRequire(path.resolve(lib) + '/'), { build } = req('esbuild');
await build({ stdin: { resolveDir: path.resolve(lib), contents: `export * from 'three'; export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  export { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'; export { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'; export * as QUARKS from 'three.quarks';` },
  bundle: true, minify: true, format: 'iife', globalName: 'THREE', target: 'es2020', outfile: game + '/vendor/three.js', define: { 'import.meta.url': '"file:///"' }, legalComments: 'eof' });
// The transcoder builds two of its helpers from text (new Function), which a strict page policy forbids; the same helpers as plain closures.
let js = fs.readFileSync(path.resolve(lib) + '/node_modules/three/examples/jsm/libs/basis/basis_transcoder.js', 'utf8');
const swap = (a, b) => { if (js.split(a).length !== 2) throw new Error('basis_transcoder.js has changed: ' + a.slice(0, 50)); js = js.replace(a, () => b); };
swap('let[args,invokerFnBody]=createJsInvoker(argTypes,isClassMethodFunc,returns,isAsync);args.push(invokerFnBody);var invokerFn=newFunc(Function,args)(...closureArgs);',
  'var invokerFn=function(...a){if(a.length!==argCount-2)throwBindingError("function "+humanName+" called with "+a.length+" arguments, expected "+(argCount-2));var destructors=needsDestructorStack?[]:null,wired=[];if(isClassMethodFunc)wired.push(argTypes[1].toWireType(destructors,this));for(var i=0;i<argCount-2;++i)wired.push(argTypes[i+2].toWireType(destructors,a[i]));var rv=cppInvokerFunc(cppTargetFunc,...wired);if(needsDestructorStack)runDestructors(destructors);else for(var i=isClassMethodFunc?1:2;i<argCount;++i)if(argTypes[i].destructorFunction!==null)argTypes[i].destructorFunction(wired[i-(isClassMethodFunc?1:2)]);if(returns)return argTypes[0].fromWireType(rv)};');
swap('var invokerFunction=newFunc(Function,params)(...args);',
  'var invokerFunction=function(obj,func,destructorsRef,args){var off=0,v=types.map(t=>{var x=t.readValueFromPointer(args+off);off+=t.argPackAdvance;return x});var rv=kind===1?new func(...v):kind===0?func.call(obj,...v):func.call(...v);if(!retType.isVoid)return emval_returnValue(retType,destructorsRef,rv)};');
const b = path.resolve(lib) + '/node_modules/three/examples/jsm/libs/basis/';
fs.writeFileSync(game + '/vendor/basis.js', '// Basis Universal transcoder (Binomial LLC, Apache-2.0), from three.js: unpacks KTX2 textures into the form the video card reads.\nwindow.BASIS={js:' + JSON.stringify(js).replace(/<\//g, '<\\/') + ',wasm:"' + fs.readFileSync(b + 'basis_transcoder.wasm').toString('base64') + '"};\n');
