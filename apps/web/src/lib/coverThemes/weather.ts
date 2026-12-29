import type { CoverTheme } from './types'

/** Weather, light and sky phenomena across different real-world settings. */
const SCENES: Array<[string, string]> = [
  ['细雨街巷', 'Fine rain falling on a quiet cobblestone lane, ripples in shallow puddles, warm reflections on wet stone walls'],
  ['暴雨将至', 'Heavy slate-blue storm clouds gathering over an open field, wind bending tall grass, first scattered raindrops on a dusty road'],
  ['雨后彩虹', 'A clear rainbow arcing over wet green hills after a passing shower, bright breaking clouds and glistening leaves'],
  ['晨雾弥漫', 'Thick white morning fog swallowing a wooden fence and bare trees, muted silver light and soft blurred depth'],
  ['初雪', 'First light snow settling on empty city rooftops and bare branches, pale gray sky, quiet untouched white surfaces'],
  ['大雪纷飞', 'Heavy snowfall across a frozen pine forest, soft white flakes suspended in cold air, deep drifts along a silent path'],
  ['霜降清晨', 'Hoarfrost coating grass blades and low shrubs in crystalline white, pale gold sunrise light just clearing the horizon'],
  ['露珠', 'Dewdrops beading on a spiderweb and green leaves at dawn, soft bokeh of meadow light behind each tiny sphere'],
  ['雷暴闪电', 'A forked lightning bolt lighting up a dark storm over wide open prairie, dramatic cloud layers and rain curtains'],
  ['冰雹之后', 'Scattered hailstones on dark wet pavement after a sudden summer storm, clearing blue sky and bright broken clouds'],
  ['晚霞', 'Vivid coral and violet sunset clouds spreading over calm coastal water, silhouettes of distant fishing boats'],
  ['金色时刻', 'Low golden sun pouring across a grassy hillside, long soft shadows and warm haze on the horizon'],
  ['蓝调时刻', 'Deep blue twilight settling over a quiet harbor, first warm lights reflecting on dark water, faint stars appearing'],
  ['星空', 'A vast canopy of stars above a silent mountain ridge, faint Milky Way glow and cool night air'],
  ['月夜', 'A bright full moon casting silver light across a still snowy valley, long blue shadows from bare trees'],
  ['日食', 'A dark solar eclipse ringed by a thin halo of fire above a hazy horizon, dimmed daylight across a quiet landscape'],
  ['沙尘风', 'Warm ochre dust wind sweeping across an arid plain, hazy sun and rippling sand near the ground'],
  ['台风过后', 'Scattered branches on a washed-clean seaside promenade, bright clearing sky and still swollen surf'],
  ['热浪', 'Shimmering heat haze above a pale sun-baked stone plaza, harsh midday light and stark short shadows'],
  ['逆温晨光', 'Low sunbeams cutting through cool valley mist, layered ridges emerging one by one in warm light'],
  ['雪后放晴', 'Brilliant blue sky above fresh snow on a small town, crisp sunlight sparkling on icy rooftops and eaves'],
  ['春雨', 'Gentle spring rain over blooming orchards, droplets hanging from pink blossoms, soft gray-green light'],
  ['秋高气爽', 'Crisp clear autumn sky over golden fields, a few high white clouds and bright transparent sunlight'],
  ['海雾', 'Cool sea fog rolling over a rocky shore, half-hidden buoys and the muffled outline of a distant lighthouse'],
  ['风起云涌', 'Towering cumulus clouds building above open farmland, strong breeze rippling through tall crops'],
  ['薄暮微光', 'Soft fading dusk light over a quiet riverside park, warm sky glow behind dark tree silhouettes'],
  ['冰雨', 'Freezing rain glazing bare branches and stone steps in clear ice, gray winter sky and glassy reflections'],
  ['山雨欲来', 'Dark clouds pressing low over a mountain valley, sudden wind sweeping across green terraced fields'],
  ['晴空万里', 'Endless clear azure sky above an open meadow of summer wildflowers, bright sunlight and a few distant birds'],
  ['雾凇', 'Rime ice coating every twig along a cold riverside in sparkling white, pale winter sun through thin mist'],
  ['极昼微光', 'Pale golden midnight sun low above an arctic fjord, calm water reflecting soft endless daylight'],
  ['骤雨初歇', 'Dark clouds breaking apart after a sudden downpour, bright sunlight returning to wet city pavement and steaming gutters'],
  ['海面微风', 'Gentle breeze stippling a wide blue sea with silver glints, a small sailboat leaning into the light'],
]

export const WEATHER_THEMES: CoverTheme[] = SCENES.map(([label, scene], index) => ({
  id: `weather-${index}`, label, scene, category: 'weather',
}))
