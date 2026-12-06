import { useId } from 'react';
import type { StepLoupe, VisualStyle } from '../types/furniture';

const captions = {
  'dowel-tap': '木销与板端孔',
  'cam-bolt': '连接螺杆',
  'cam-lock': '偏心轮锁紧',
  'back-nail': '背板钉入',
  'wall-bracket': '防倾倒角码',
  'shelf-pin': '层板托钉',
};

export function ManualLoupe({ loupe, visualStyle }: { loupe: StepLoupe; visualStyle: VisualStyle }) {
  const marker = useId();
  const wood = visualStyle === 'line-manual' ? '#f0eee8' : '#e1cca9';
  const face = visualStyle === 'line-manual' ? '#faf9f6' : '#eee1cb';
  const steel = '#d6d8d9';
  const arrow = (d: string) => <path d={d} fill="none" markerEnd={`url(#${marker})`} />;
  return (
    <figure className="manual-loupe" aria-label={loupe.caption || captions[loupe.kind]}>
      <svg viewBox="0 0 168 168" role="img" aria-label={captions[loupe.kind]} fill="none" stroke="#161614" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
        <defs><marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M1 1l5 2.5L1 6" /></marker></defs>
        {loupe.kind === 'dowel-tap' && <>
          <path d="M18 107l36-19 94 10-36 22z" fill={face}/><path d="M18 107v28l94 13v-28zm94 13l36-22v25l-36 25" fill={wood}/>
          <ellipse cx="82" cy="100" rx="9" ry="4"/><path d="M73 100v24q10 6 18 0v-24" strokeDasharray="3 3"/>
          <path d="M75 49v29q8 7 14 0V49" fill={wood}/><ellipse cx="82" cy="49" rx="7" ry="3" fill={face}/>
          <path d="M78 55v21m4-20v22m4-22v20" opacity=".55"/>{arrow('M108 58v28')}
        </>}
        {loupe.kind === 'cam-bolt' && <>
          <path d="M20 107l39-19 91 14-37 24z" fill={face}/><path d="M20 107v24l93 15v-20zm93 19l37-24v24l-37 20" fill={wood}/>
          <ellipse cx="82" cy="104" rx="8" ry="4"/><path d="M78 52h8v44h-8z" fill={steel}/><path d="M75 49q7-7 14 0v6H75zM77 82l10 3m-10 2 10 3m-10 2 10 3"/>
          {arrow('M54 53c-8 20 45 23 50 5')}
        </>}
        {loupe.kind === 'cam-lock' && <>
          <path d="M20 86l120-14 20 53-126 16z" fill={wood}/><ellipse cx="86" cy="106" rx="28" ry="16" fill={steel}/>
          <path d="M80 96h10v6h9v6h-9v8H80v-8h-9v-6h9zM106 109l4 3-7 3"/>
          <path d="M79 47l10-1 1 50-8 8-3-8z" fill={steel}/><path d="M73 26q10-9 22 0v26q-11 8-22 0z" fill={wood}/>
          {arrow('M50 83c-14-23 48-34 64-12')}
        </>}
        {loupe.kind === 'back-nail' && <>
          <path d="M18 109l59-26 71 18-59 29z" fill={face}/><path d="M18 109v22l71 19v-20l59-29v22l-59 27" fill={wood}/>
          <path d="M32 103l60 14 46-22-59-15z" fill={steel}/><path d="M84 65h11m-5 0v38l-3 3-1-4V65" fill={steel}/>
          <path d="M64 44l47-7 3 14-47 7zm8-1L56 26l5-6 21 21" fill={steel}/><path d="M77 61l-6 7m32-12 5 8"/>{arrow('M120 61v24')}
        </>}
        {loupe.kind === 'wall-bracket' && <>
          <path d="M24 38h120v78H24z" fill={face}/><path d="M24 116l39-22h81v24l-40 25H24z" fill={wood}/>
          <path d="M78 67h24v35l24 3-10 16-38-8z" fill={steel}/><ellipse cx="89" cy="85" rx="5" ry="8"/><ellipse cx="101" cy="111" rx="7" ry="4"/>
          <path d="M88 87l20-17 4 4-20 16zM112 69l6-5 6 7-7 5z" fill={steel}/>{arrow('M134 67l-13 12')}
        </>}
        {loupe.kind === 'shelf-pin' && <>
          <path d="M96 29l36 12v104l-36-12z" fill={wood}/><path d="M132 41l12-8v105l-12 7z" fill={face}/>
          {[53,72,91,110,129].map((y) => <ellipse key={y} cx="113" cy={y} rx="3" ry="4"/>)}
          <path d="M49 80l22 6v-5l8 3v4l23 7v8l-24-7v4l-8-3v-4l-21-6z" fill={steel}/>
          <path d="M53 80l21 6m8 1 16 5" opacity=".55"/>{arrow('M52 64l43 13')}
        </>}
      </svg>
    </figure>
  );
}
