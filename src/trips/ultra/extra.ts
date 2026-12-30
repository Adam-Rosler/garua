/** Three classes of three.js that only this level needs. Imported from 'three' they would land in the file every phone loads. */
import { ClampToEdgeWrapping, Color, MeshStandardMaterial, Texture, Vector2, type CompressedArrayTexture as ArrayType, type CompressedTexture as FlatType, type MeshPhysicalMaterial, type MeshPhysicalMaterialParameters } from 'three';

/** MeshPhysicalMaterial as the renderer knows it; only the clear coat is used here */
class Coated extends MeshStandardMaterial {
  constructor(parameters:MeshPhysicalMaterialParameters={}){
    super();
    Object.assign(this,{
      isMeshPhysicalMaterial:true,type:'MeshPhysicalMaterial',defines:{STANDARD:'',PHYSICAL:''},
      clearcoat:0,clearcoatMap:null,clearcoatRoughness:0,clearcoatRoughnessMap:null,clearcoatNormalScale:new Vector2(1,1),clearcoatNormalMap:null,
      anisotropy:0,anisotropyRotation:0,anisotropyMap:null,diffuseRoughness:0,diffuseRoughnessMap:null,dispersion:0,ior:1.5,reflectivity:.5,retroreflectivity:0,
      iridescence:0,iridescenceMap:null,iridescenceIOR:1.3,iridescenceThicknessMinimum:100,iridescenceThicknessMaximum:400,iridescenceThicknessMap:null,
      sheen:0,sheenColor:new Color(0),sheenColorMap:null,sheenRoughness:1,sheenRoughnessMap:null,
      transmission:0,transmissionMap:null,thickness:0,thicknessMap:null,attenuationDistance:Infinity,attenuationColor:new Color(1,1,1),
      specularIntensity:1,specularIntensityMap:null,specularColor:new Color(1,1,1),specularColorMap:null,
    });
    this.setValues(parameters);
  }
}
export const PhysicalMaterial=Coated as unknown as typeof MeshPhysicalMaterial;

class Blocks extends Texture {
  constructor(mipmaps:object[],width:number,height:number,format:never,type:never){
    super(undefined,undefined,undefined,undefined,undefined,undefined,format,type);
    Object.assign(this,{isCompressedTexture:true,image:{width,height},mipmaps,flipY:false,generateMipmaps:false});
  }
}
class BlockArray extends Blocks {
  layerUpdates=new Set<number>();
  constructor(mipmaps:object[],width:number,height:number,depth:number,format:never,type:never){
    super(mipmaps,width,height,format,type);
    Object.assign(this,{isCompressedArrayTexture:true,wrapR:ClampToEdgeWrapping});(this.image as {depth:number}).depth=depth;
  }
  addLayerUpdate(i:number){this.layerUpdates.add(i);}
  clearLayerUpdates(){this.layerUpdates.clear();}
}
export const BlockTexture=Blocks as unknown as typeof FlatType,BlockArrayTexture=BlockArray as unknown as typeof ArrayType;
