import {whole} from '../price';
export interface AskPanel {
  key(code:string):boolean;
  hide(on:boolean):void;
  close():void;
}
/** The choice panel of a street scene. The city goes on while you decide: it
 * replaces the thumb controls instead of covering them, and leaves the pause,
 * camera and map buttons where they are. */
export class Ask {
  private box?:HTMLElement;
  private panel?:AskPanel;
  private buttons:HTMLButtonElement[]=[];
  private chosen=-1;
  private observer?:ResizeObserver;
  constructor(private view:HTMLElement,private play:HTMLElement) {}
  get open(){return !!this.box||!!this.panel;}
  get answer(){return this.chosen;}
  mount(panel:AskPanel) {
    this.close();
    this.panel=panel;
  }
  unmount(panel:AskPanel) {
    if(this.panel===panel)this.panel=undefined;
  }
  /** `even`: one of the answers is right, so none is painted as the obvious one */
  show(question:string,options:string[],even=false) {
    this.close();
    const box=this.box=document.createElement('section');
    box.className='ph-ask';
    box.setAttribute('role','group');
    box.setAttribute('aria-label',question);
    const text=document.createElement('p');
    text.textContent=whole(question);
    const list=document.createElement('div');
    list.dataset.n=String(options.length);if(even)list.dataset.even='';
    this.buttons=options.map((label,i)=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=whole(label);
      b.addEventListener('click',()=>{this.chosen=i;});
      list.append(b);
      return b;
    });
    box.append(text,list);
    this.view.append(box);
    this.play.dataset.ask='open';
    this.view.dataset.ask='open';
    const measure=()=>this.view.style.setProperty('--ask-h',box.offsetHeight+'px');
    measure();
    if(typeof ResizeObserver!=='undefined'){this.observer=new ResizeObserver(measure);this.observer.observe(box);}
  }
  hide(on:boolean){if(this.box)this.box.hidden=on;this.panel?.hide(on);}
  key(code:string) {
    if(this.panel)return this.panel.key(code);
    const n=/^(?:Digit|Numpad)([1-9])$/.exec(code);
    if(n){if(this.buttons[+n[1]-1])this.chosen=+n[1]-1;return true;}
    const at=this.buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step={ArrowRight:1,ArrowDown:1,KeyD:1,KeyS:1,ArrowLeft:-1,ArrowUp:-1,KeyA:-1,KeyW:-1,Tab:1}[code];
    if(step){this.buttons[(Math.max(at,step<0?0:-1)+step+this.buttons.length)%this.buttons.length].focus();return true;}
    if(code==='Enter'||code==='Space'||code==='KeyE'){this.chosen=Math.max(0,at);return true;}
    return false;
  }
  close() {
    if(this.panel){const p=this.panel;this.panel=undefined;p.close();}
    this.observer?.disconnect();this.observer=undefined;
    this.box?.remove();this.box=undefined;this.buttons=[];this.chosen=-1;
    delete this.play.dataset.ask;delete this.view.dataset.ask;
    this.view.style.removeProperty('--ask-h');
  }
}
