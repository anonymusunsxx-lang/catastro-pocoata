const fs = require('fs');
const s = "import { Injectable } from '@angular/core';\n" +
"import { featureCenter } from '../data/catastro-geometry';\n" +
"import type {\n" +
"  Ambiente,\n" +
"  CatastroFeature,\n" +
"  Propietario,\n" +
"  Vivienda,\n" +
"} from '../data/catastro.types';\n";
fs.writeFileSync('tmp_patch.js', s);
