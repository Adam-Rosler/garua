// Player weather is a free-roam preference. Save games, live weather and
// scripted conditions all use this same Env in the desktop game.
import assert from 'node:assert/strict';
import { Env, climateAt } from '../../src/world/env';

function setup() {
  const env = new Env(), changes: string[] = [];
  const game = { started: true, isLoading: false, visiting: false, testing: false, story: { active: false }, acts: { active: false }, cine: { active: false } };
  const user = { weatherMode: 'auto', liveWeather: false };
  env.ctx = { settings: { user }, game, events: { emit: (_: string, e: any) => changes.push(e.name) } };
  env.setTime(16.5);
  env.setWeather('haze', 0, 3);
  changes.length = 0;
  return { env, changes, game, user };
}

{
  const { env, changes, user, game } = setup();
  user.weatherMode = 'garua';
  game.started = false;
  env.update(.1);
  assert.equal(env.weather, 'haze', 'title');
  game.started = true;
  for (const k of ['isLoading', 'testing', 'visiting'] as const) {
    game[k] = true; env.update(.1); game[k] = false;
    assert.equal(env.weather, 'haze', k);
  }
  env.paused = true; env.update(.1); env.paused = false; env.update(0);
  assert.equal(env.weather, 'haze', 'wait until play resumes');
  env.update(.05);
  assert.equal(env.weather, 'garua');
  assert.ok(env.state.rain > 0 && env.state.rain < .05, 'a soft start');
  for (let i = 0; i < 120; i++) env.update(.05);
  assert.ok(env.state.rain > .17 && env.state.wet > .1);
  assert.ok(env.forecast().every(f => f.weather === 'garua'));
  assert.deepEqual(changes, ['garua'], 'one notification per change');
  const saved = JSON.parse(JSON.stringify(env.save()));
  assert.equal(saved.weather, 'haze', 'manual drizzle stays out of the save');
  assert.equal(saved.wet, 0);
  user.weatherMode = 'clear';
  for (let i = 0; i < 120; i++) env.update(.05);
  assert.ok(env.state.rain < .01 && env.state.wet > .1, 'rain stops while the ground dries slowly');
  assert.deepEqual(changes, ['garua', 'clear']);
  user.weatherMode = 'auto';
  env.update(.1);
  assert.equal(env.weather, 'haze', 'return to the opening hold');
  user.weatherMode = 'garua'; env.update(.1);
  env.load(saved);
  assert.equal(env.weather, 'haze', 'load discards any previous temporary overlay');
  env.update(.1);
  assert.equal(env.weather, 'garua');
  env.timeScale = 3600; env.update(3.1);
  assert.equal(env.auto, true);
  assert.equal(env.weather, 'garua', 'choice covers the climate change');
  user.weatherMode = 'auto';
  env.update(.1);
  assert.equal(env.weather, climateAt(env.year, env.day, 18), 'automatic follows the new slot');
  env.setWeather('clear', 0);
  delete saved.holdUntil;
  env.load(saved); env.update(3.01);
  assert.ok(env.auto, 'legacy holds recover even after an infinite title hold');
  user.weatherMode = 'storm'; env.update(.01);
  assert.equal(env.weather, climateAt(env.year, env.day, 18), 'unknown settings fall back to automatic');
}

{
  const { env, game, user } = setup();
  user.weatherMode = 'clear'; env.update(.1);
  for (const scripted of [game.story, game.acts, game.cine]) {
    scripted.active = true;
    env.setWeather('garua', 0, 3);
    env.update(.1);
    assert.equal(env.weather, 'garua');
    assert.equal(env.state.rain, .18);
    assert.equal(env.save().weather, 'garua', 'script has authority in the checkpoint');
    env.setWeather('auto'); scripted.active = false;
    env.update(.1);
    assert.equal(env.weather, 'clear', 'resume preference after scripted sequence');
  }
  game.story.active = true;
  env.update(.1);
  assert.equal(env.weather, climateAt(env.year, env.day, 15), 'a scene without a weather command uses the natural sky');
}

{
  const old = globalThis.fetch;
  let deliver!: (value: any) => void, calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return { json: () => new Promise(r => { deliver = r; }) } as Response;
  };
  try {
    const { env, game, user } = setup();
    user.liveWeather = true; user.weatherMode = 'clear';
    env.update(.1);
    assert.equal(calls, 0);
    user.weatherMode = 'auto'; env.update(.1); await Promise.resolve();
    assert.equal(calls, 1);
    game.story.active = true;
    env.setWeather('fog', 0, 3);
    deliver({ current: { weather_code: 51, temperature_2m: 16 } });
    await new Promise(r => setTimeout(r, 0));
    env.update(.1);
    assert.equal(env.weather, 'fog', 'late live response cannot override the story');
    user.weatherMode = 'clear'; game.story.active = false;
    env.update(.1);
    assert.equal(env.weather, 'clear');
    user.weatherMode = 'auto'; env.update(.1);
    assert.equal(env.weather, 'garua', 'automatic restores the opted-in Lima weather');
    assert.equal(calls, 1, 'reuse the fresh result');
  } finally { globalThis.fetch = old; }
}

console.log('Free-roam weather, saves, live responses and story precedence passed');
