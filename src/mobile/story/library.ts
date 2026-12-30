import {Writer,type Script} from './script';
import type {Labels} from './guide';
import {outcomes,role,section,unlocked,type Checkpoint,type StoryBook} from './records';
import {origins} from './origins';
import {deuda} from './deuda';
import {blindado} from './blindado';
import {jose} from './jose';

const authors={maca:origins,teo:origins,deuda,blindado,jose};

// Rebuild the path from decisions, never from coordinates or costs in a save.
export function storyFor(t:Labels,run:Checkpoint,book:StoryBook,resolving=false):Script{
  if(role(run.id,run.lead)!==run.lead||!unlocked(book,run.id,run.lead))throw Error('Unavailable chapter');
  const writer=new Writer(t,run,book);
  authors[section(run.id)](writer);
  const script=writer.script;
  if(script.ending && !(outcomes[run.id] as readonly string[]).includes(script.ending))throw Error('Unknown ending');
  if(!script.steps[run.step]||run.answers.length!==script.steps.slice(0,run.step+Number(resolving)).filter(s=>s.decision).length)
    throw Error('Invalid story checkpoint');
  return script;
}
