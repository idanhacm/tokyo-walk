// Pane boundaries in the original cells, measured from the top left.
// Exclude sash bars, shutters, balcony rails, noren and open counters.
// Coordinates here use the sheet's aspect, before sheet() removes its gutter.
const windowRects = [
  [[50,84,139,192],[147,84,231,192],[287,84,377,192],[385,84,470,192],
   [50,333,139,446],[147,333,231,446],[287,333,377,446],[385,333,470,446]],
  [[62,94,138,155],[148,94,214,155],[305,94,375,155],[385,94,459,155],
   [62,331,138,396],[148,331,214,396],[305,331,375,396],[385,331,459,396]],
  [[25,75,136,211],[142,75,251,211],[265,75,376,211],[383,75,488,211],
   [25,322,136,458],[142,322,251,458],[265,322,376,458],[383,322,488,458]],
  [[91,97,156,152],[163,97,226,152],[307,97,375,148],[383,97,442,148],
   [84,335,155,388],[163,335,226,388],[304,335,373,392],[383,335,451,392]],
];
// Apply the mask in the photo's own UVs, after mirroring, storey
// swaps and parallax at the window reveal (facadePhotoGlsl).
function photoGlass(shader, kind) {
  shader.uniforms.paneBounds = { value: windowRects[kind].map((b) =>
    new T.Vector4(...b.map((p) => (p / 512 - 3 / 627) / (1 - 6 / 627)))) };
}
const photoMaskGlsl = `
    vec2 uv=vec2(photoF.x,1.-photoF.y);
    vec2 fw=max(abs(photoDx)+abs(photoDy),vec2(.0005));
    for(int k=0;k<8;k++) {
      vec4 b=paneBounds[k];
      vec2 coverage=smoothstep(-fw*.45,fw*.45,min(uv-b.xy,b.zw-uv));
      photoGlassMask=max(photoGlassMask,coverage.x*coverage.y);
    }
    photoGlassMask*=1.-photoJamb;`;
