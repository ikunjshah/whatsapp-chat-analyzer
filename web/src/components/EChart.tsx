import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, GraphChart, HeatmapChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent, VisualMapComponent, DataZoomComponent, MarkLineComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'
import { INK2, INK3, LINE } from '../ui/theme'

echarts.use([BarChart, LineChart, HeatmapChart, GraphChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, DataZoomComponent, MarkLineComponent, SVGRenderer])

/** Shared defaults: recessive axes, text in ink tokens, hover tooltips on everything. */
export const baseOption = {
  textStyle: { fontFamily: 'Mukta Vaani, system-ui, sans-serif', color: INK2 },
  tooltip: {
    backgroundColor: '#161a33',
    borderWidth: 0,
    padding: [8, 12],
    textStyle: { color: '#fff', fontSize: 13 },
    extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(22,26,51,.18);',
  },
  animationDuration: 500,
}

export const axisStyle = {
  axisLine: { lineStyle: { color: LINE } },
  axisTick: { show: false },
  axisLabel: { color: INK3, fontSize: 12 },
  splitLine: { lineStyle: { color: LINE, type: 'dashed' as const } },
}

export function EChart({ option, height = 280, label }: { option: EChartsCoreOption; height?: number; label: string }) {
  const el = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    if (!el.current) return
    chart.current = echarts.init(el.current, undefined, { renderer: 'svg' })
    const ro = new ResizeObserver(() => chart.current?.resize())
    ro.observe(el.current)
    return () => {
      ro.disconnect()
      chart.current?.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption({ ...baseOption, ...option }, true)
  }, [option])

  return <div ref={el} role="img" aria-label={label} style={{ height, width: '100%' }} />
}
