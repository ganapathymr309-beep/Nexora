import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip
} from 'recharts'

function compactAxisLabel(value) {
  const label = String(value)
  const replacements = {
    communication: 'Comms',
    'career Preparation': 'Career prep',
    'target Alignment': 'Target align'
  }
  const compact = replacements[label] || label
  return compact.length > 12 ? `${compact.slice(0, 11)}…` : compact
}

export function ReadinessRadarChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <RadarChart data={data} margin={{ top: 12, right: 20, bottom: 8, left: 20 }}>
        <PolarGrid stroke="#34384a" />
        <PolarAngleAxis dataKey="subject" tickFormatter={compactAxisLabel} tick={{ fill: '#b7bdcd', fontSize: 10 }} />
        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
        <Radar dataKey="A" name="Measured readiness" stroke="#a397ff" fill="#8978ff" fillOpacity={0.28} />
        <Tooltip />
      </RadarChart>
    </ResponsiveContainer>
  )
}

export function CareerTwinRadarChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <RadarChart data={data} margin={{ top: 12, right: 24, bottom: 8, left: 24 }}>
        <PolarGrid stroke="#34384a" />
        <PolarAngleAxis dataKey="name" tickFormatter={compactAxisLabel} tick={{ fill: '#b7bdcd', fontSize: 10 }} />
        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
        <Radar name="Evidence score" dataKey="current" stroke="#a397ff" fill="#8978ff" fillOpacity={0.25} />
        <Radar name="Required skill" dataKey="target" stroke="#55ddbd" fill="#45d3b3" fillOpacity={0.08} />
        <Tooltip />
      </RadarChart>
    </ResponsiveContainer>
  )
}
