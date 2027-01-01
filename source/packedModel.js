import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {unpackBytes,exactBuffer} from './bytes.js'

// Each parse owns its GLTF parser. All embedded models share decoder setup.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export function loadPackedModel(data){
 return parseModel(unpackBytes(data))
}
export function parseModel(bytes){
 return loader.parseAsync(exactBuffer(bytes),'')
}
