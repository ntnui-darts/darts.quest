<template>
  <div :style="{ position: 'relative', width: 'auto', height: `${height}px` }">
    <button
      v-if="showSmoothButton"
      style="position: absolute; right: 0; top: -3em"
      :class="{ selected: smoothEnabled }"
      @click="smoothEnabled = !smoothEnabled"
    >
      Smooth
    </button>
    <canvas ref="chartElement"></canvas>
  </div>
</template>

<script lang="ts" setup>
import { Chart, ChartDataset } from 'chart.js'
import 'chartjs-adapter-date-fns'
import { onMounted, ref, watch } from 'vue'
import { Point, smoothPoints } from './chart'

const props = withDefaults(
  defineProps<{
    datasets: ChartDataset<'line', Point[]>[]
    showSmoothButton?: boolean
    // Lines with fewer points than this are not drawn.
    minPoints?: number
    height?: number
    showPoints?: boolean
  }>(),
  { showSmoothButton: true, minPoints: 4, showPoints: false, height: 500 }
)

const chartElement = ref<HTMLCanvasElement | null>(null)
const smoothEnabled = ref(props.showSmoothButton)
let chart: Chart<any> | null = null

const buildChart = async () => {
  if (!chartElement.value) return

  let datasets = props.datasets
    .filter((data) => data.data.length >= props.minPoints)
    .map((dataset) => ({
      ...dataset,
      data: smoothEnabled.value ? smoothPoints(dataset.data) : dataset.data,
      cubicInterpolationMode: smoothEnabled.value ? 'monotone' : 'default',
      pointHoverRadius: 12,
      pointHitRadius: 12,
      borderWidth: dataset.borderWidth ?? 4,
      pointRadius: dataset.pointRadius ?? (props.showPoints ? 5 : 0),
    }))

  if (smoothEnabled.value && props.datasets.length == 1) {
    const dataset = props.datasets[0]
    datasets = [
      {
        ...dataset,
        label: `Smooth`,
        borderColor: 'rgb(19, 221, 97)',
        data: smoothPoints(dataset.data),
        cubicInterpolationMode: 'monotone',
        pointHoverRadius: 12,
        pointHitRadius: 12,
        borderWidth: 4,
        pointRadius: 0,
      },
      {
        ...dataset,
        borderColor: '#555555',
        cubicInterpolationMode: 'default',
        pointHoverRadius: 12,
        pointHitRadius: 12,
        borderWidth: 4,
        pointRadius: 0,
      },
    ]
  }

  if (datasets.length == 1) {
    datasets[0].borderColor = 'rgb(19, 221, 97)'
  }

  if (chart) {
    chart.data.datasets = datasets
    chart.update()
    return
  }

  chart = new Chart(chartElement.value, {
    type: 'line',
    data: {
      //@ts-ignore
      datasets,
    },
    options: {
      maintainAspectRatio: false,
      scales: {
        x: {
          type: 'time',
        },
      },
    },
  })
}

onMounted(() => {
  buildChart()
})

watch(
  () => [props.datasets, smoothEnabled.value],
  () => buildChart()
)
</script>
