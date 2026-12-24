import {qualifications,type Route} from '../lib/qualifications'

export default function QualificationPicker({value,onChange}:{value:Route,onChange:(route:Route)=>void}){
 return <div className="qual-picker" role="group" aria-label="Admission qualification">
  {qualifications.map(q=><button key={q} type="button" aria-pressed={value===q} onClick={()=>onChange(q)}
    aria-label={q==='A-Level'?'Singapore A-Level':q}>
    {q==='A-Level'?<><span className="qual-context">Singapore </span>A-Level</>:q}
  </button>)}
 </div>
}
