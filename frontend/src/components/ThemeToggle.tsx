import {useState} from 'react';
import {Moon, Sun} from 'lucide-react';

const read=():'dark'|'light'=>document.documentElement.dataset.theme==='light'?'light':'dark';

/** Dark / light switch. The choice is remembered in this browser. */
export default function ThemeToggle({inline=false}:{inline?:boolean}) {
  const [theme,setTheme]=useState<'dark'|'light'>(read);
  const flip=()=>{
    const next=theme==='dark'?'light':'dark';
    document.documentElement.dataset.theme=next;
    try{localStorage.setItem('qa-theme',next);}catch{/* private window: the choice just is not remembered */}
    setTheme(next);
  };
  return <button type="button" className={`secondary theme-toggle${inline?' inline':''}`} onClick={flip} aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} title={theme==='dark'?'Light mode':'Dark mode'}>{theme==='dark'?<Sun size={15}/>:<Moon size={15}/>}</button>;
}
