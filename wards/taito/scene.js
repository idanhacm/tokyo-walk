const axis = (z) => -24.3 - (z + 52) * 0.076;
const templeWay = (x, z) => z < -34 && z > -430 && Math.abs(x - axis(z)) < (z < -315 ? 19 : 10.6);
// name, local caption, easting, southing, yaw, elevation
const stops = [
  ['Kaminarimon', 'Asakusa', -25.61, -34.9, 0.076, 0.197],
  ['Nakamise', 'Asakusa', axis(-112), -112, 0.076, 0.05],
  ['Hōzōmon', 'Asakusa', axis(-311), -311, 0.076, 0.215],
  ['Sensō-ji', 'Main hall', 3.4, -384, 0.08, 0.157],
  ['Five-story pagoda', 'Temple grounds', -10, -363, -1.36, 0.36],
  ['Sumida River', 'Riverside walk', 196, -34, 0.77, 0.02],
  ['Kappabashi', 'Kitchen Town', -756, -9, 0.08, 0.095],
  ['Ameyoko', 'Ueno market', -1979, 162, -0.157, 0.11],
  ['Shinobazu Pond', 'Bentendō', -2216, -214.5, -2.03, 0.08],
  ['Ueno Park', 'Fountain square', -1977, -648, 0.53, 0.025],
  ['National Museum', 'Ueno Park', -1872, -856, 0.52, 0.105],
  ['Yanaka', 'Cemetery avenue', -2302, -1473, 0, 0.105],
  ['Iriya', 'Shitaya', -1095, -1102, 0.17, 0.08],
  ['Minowa', 'Northern Taitō', -503, -2070, 0.68, 0.11],
  ['Kuramae', 'Craft district', -269, 738, 0.48, 0.09],
  ['Asakusabashi', 'Station district', -1086, 1482, 0.02, 0.1],
  ['Asakusa Florist', 'Step in · Face the flowers', -22.053, 15.205, 1.678, -.23],
];
const markerOffsets = [
  [-72, 42],
  [-103, -7],
  [-82, -60],
  [-15, -71],
  [-144, -58],
  [58, 27],
];
markerOffsets[16] = [6, 84];
const parks = [
  [-2080, -677, 458, 425, 970],
  [-2165, -363, 185, 365, 360],
  [-2330, -1540, 172, 315, 380],
  [-2360, -139, 224, 285, 220],
  [-18, -425, 119, 120, 115],
  [614, -510, 82, 110, 90],
];
function localSigns() {
  for (const args of [
    ['gate', '山 龍 金', '#142821', '#ffd062'],
    ['temple', '浅草寺', '#24231c', '#ffcc68', true],
    ['nakamise', '仲見世', '#fff3d9', '#251e20'],
    ['market', '浅草仲見世', '#fff2d7', '#241c1a', true],
    ['road', '雷門通り', '#fff2d7', '#241c1a', true],
    ['ame', 'アメ横', '#1e6560', '#fff2ba'],
    ['kappa', 'かっぱ橋道具街', '#214351', '#ffebbc'],
    ['museum', '東京国立博物館', '#413c37', '#fff0cb'],
    ['yanaka', '谷中霊園', '#3a4642', '#fbefce'],
    ['benten', '弁天堂', '#241715', '#ffd453', true],
    ['station', '浅草橋駅', '#f1eddf', '#225742'],
    ['minowa', '三ノ輪', '#24627b', '#fffdf1'],
    ['iriya', '入谷', '#244858', '#ffedcc'],
    ['kuramae', '蔵前', '#614037', '#ffedcc'],
  ])
    sign(...args);
}

const mapFrame = [3220, 2510, 3.82];
const reserveSite = (x, z) =>
  templeWay(x, z) ||
  (Math.abs(x - 8) < 24 && Math.abs(z + 453) < 27) ||
  Math.hypot(x + 55, z + 374) < 31 ||
  Math.hypot(x + 2310, z + 170) < 53;
const skipPlanting = (x, z) =>
  templeWay(x, z) || Math.hypot(x - 8, z + 453) <= 47 || Math.hypot(x + 2310, z + 170) <= 23;
const shoppingArea = (x, z) =>
  Math.abs(x - axis(z)) < 60 || Math.abs(x + 1980) < 35 || Math.abs(x + 736) < 35;
const pavedPath = (x, z) => Math.hypot(x + 2037, z + 589) < 230;
const pedestrianStreet = templeWay;
const localStop = (x, z) => (templeWay(x, z) && z < -65 && z > -294 ? stops[1] : null);
