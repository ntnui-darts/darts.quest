<template>
  <h2>Elo Rating</h2>
  <table v-if="userId">
    <thead>
      <th>Game Type</th>
      <th>Elo Rating</th>
    </thead>
    <tbody>
      <tr v-for="(value, name) in personalElo">
        <td>{{ GameTypeNames[name] }}</td>
        <td>{{ Math.round(value ?? initialElo) }}</td>
      </tr>
    </tbody>
  </table>

  <h2>Number of Games</h2>
  <Chart :datasets="numberOfGamesDataset" :show-smooth-button="false"></Chart>

  <RivalsStatistics
    :user-id="userId"
    @open="(id) => emit('openHeadToHead', id)"
  ></RivalsStatistics>

  <h2>Tournaments</h2>
  <p v-if="!tournamentHistory.length">No x01 tournaments played yet.</p>
  <template v-else>
    <div class="row options">
      <button
        v-for="period in tournamentPeriods"
        :key="period.text"
        :class="{ selected: tournamentMonths == period.months }"
        @click="tournamentMonths = period.months"
      >
        {{ period.text }}
      </button>
    </div>
    <p v-if="!shownTournaments.length">No tournaments in this period.</p>
    <template v-else>
      <h3>Progress</h3>
      <div
        style="
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 8px;
          text-align: center;
        "
      >
        <div v-for="stat in stageStats" :key="stat.label">
          <div style="font-size: 1.8em; font-weight: 700; line-height: 1.2">
            {{ stat.value }}
          </div>
          <div style="font-size: 0.8em; opacity: 0.7">{{ stat.label }}</div>
        </div>
      </div>
      <p style="font-size: 0.85em; opacity: 0.7">
        The number of times you have won a tournament, or got to that stage or
        further. A round robin counts as a win when you finished first. The
        stages are only counted in brackets that had them.
      </p>
      <p style="font-size: 0.85em; opacity: 0.7">
        Your results in x01 tournaments, one point for each tournament. The
        dashed line is the trend over the tournaments shown. A dart on a double
        is a dart thrown when the score left could be finished with that dart (a
        double or the bull), whether it hit or not. Checkout is the share of
        those darts that finished the leg. Only counted for legs played with
        double out.
      </p>
      <template v-for="chart in tournamentCharts" :key="chart.title">
        <h3>{{ chart.title }}</h3>
        <Chart
          :datasets="chart.datasets"
          :show-smooth-button="false"
          :min-points="1"
          :show-points="true"
          :height="300"
        ></Chart>
        <p style="font-size: 0.85em; opacity: 0.7">{{ chart.trendText }}</p>
      </template>
      <table>
        <thead>
          <th>Tournament</th>
          <th>Legs</th>
          <th>Avg</th>
          <th>First 9</th>
          <th>Checkout</th>
          <th>Result</th>
        </thead>
        <tbody>
          <tr v-for="t in shownTournaments.toReversed()" :key="t.tournamentId">
            <td>{{ t.name }}<br />{{ t.date.toLocaleDateString() }}</td>
            <td>{{ t.legs }}</td>
            <td>{{ t.average.toFixed(1) }}</td>
            <td>{{ t.first9Average.toFixed(1) }}</td>
            <td>
              <template v-if="t.checkoutPercent == null">–</template>
              <template v-else>
                {{ t.checkoutPercent.toFixed(0) }}%<br />
                <span style="font-size: 0.8em; opacity: 0.7">
                  {{ t.doubleHits }}/{{ t.doubleDarts }}
                </span>
              </template>
            </td>
            <td>
              <template v-if="!tournamentResults.get(t.tournamentId)"
                >–</template
              >
              <template v-else>
                <span
                  :style="{
                    fontWeight: tournamentResults.get(t.tournamentId)?.winner
                      ? 700
                      : 400,
                    color: tournamentResults.get(t.tournamentId)?.winner
                      ? 'var(--c-green-light)'
                      : 'inherit',
                  }"
                >
                  {{ tournamentResults.get(t.tournamentId)?.text }}
                </span>
                <br v-if="tournamentResults.get(t.tournamentId)?.inProgress" />
                <span
                  v-if="tournamentResults.get(t.tournamentId)?.inProgress"
                  style="font-size: 0.8em; opacity: 0.7"
                >
                  ongoing
                </span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </template>

  <h2>Dartboard Distribution</h2>
  <div class="row options">
    <button
      v-for="type in ['X01', 'Round the Clock']"
      @click="selectedDartboardChart = type"
      :class="{ selected: selectedDartboardChart == type }"
    >
      {{ type }}
    </button>
  </div>
  <!-- style="position: sticky; top: 1em; z-index: 10"> -->
  <div class="row options">
    <button
      v-for="days in [7, 30, 365] as const"
      @click="setLastDays(days)"
      :class="{ selected: selected == days }"
    >
      Last {{ days }} days
    </button>
  </div>
  <DartboardChart
    :visits="selectedVisits"
    :width="300"
    :height="300"
    :stat-type="selectedStatType"
  ></DartboardChart>

  <h2>Recent Games</h2>
  <div style="display: flex; flex-direction: column; gap: 1em">
    <template v-for="leg in statsStore.legs.slice(-10).toReversed()">
      <!-- v-for hack to assign game variable -->
      <template v-for="game in [gameMap.get(leg.gameId)]">
        <LegStats v-if="game" :leg="leg" :game="game"></LegStats>
      </template>
    </template>
  </div>
</template>

<script lang="ts" setup>
import DartboardChart from '@/components/DartboardChart.vue'
import {
  getEntriesSince,
  getTournamentHistory,
  getTrendLine,
  MIN_TREND_POINTS,
  TournamentHistoryEntry,
} from '@/functions/tournamentHistory'
import LegStats from '@/components/LegStats.vue'
import { GameType, GameTypeNames } from '@/games/games'
import {
  countStages,
  getTournamentResult,
  TournamentResult,
} from '@/functions/tournamentResult'
import { useAuthStore } from '@/stores/auth'
import { initialElo, useEloStore } from '@/stores/elo'
import { useStatsStore } from '@/stores/stats'
import { useTournamentStore } from '@/stores/tournament'
import { supabase } from '@/supabase'
import { Visit } from '@/types/game'
import { addDays } from 'date-fns'
import { computed, onMounted, ref } from 'vue'
import { ChartDataset } from 'chart.js'
import { Point } from './chart'
import Chart from './LineChart.vue'
import RivalsStatistics from './RivalsStatistics.vue'

const emit = defineEmits<{ openHeadToHead: [opponentId: string] }>()

const toYyyyMmDd = (date: Date) => date.toISOString().split('T')[0]

const statsStore = useStatsStore()
const eloStore = useEloStore()
const tournamentStore = useTournamentStore()

const startDate = ref('2023-10-01')
const endDate = ref(toYyyyMmDd(new Date()))
const selected = ref<7 | 30 | 365 | 'other'>(365)
const selectedDartboardChart = ref<string>('X01')

const setLastDays = (days: 7 | 30 | 365) => {
  endDate.value = toYyyyMmDd(addDays(new Date(), 1))
  startDate.value = toYyyyMmDd(addDays(new Date(), -days))
  selected.value = days
}

const selectedVisits = computed<Visit[]>(() => {
  if (selectedDartboardChart.value == 'X01') {
    return x01Visits.value ?? []
  } else if (selectedDartboardChart.value == 'Round the Clock') {
    return rtcVisitsDartboard.value ?? []
  } else return []
})

const selectedStatType = computed<GameType>(() => {
  return dartboardChartTypeMap[selectedDartboardChart.value] ?? 'x01'
})

const userId = computed(() => useAuthStore().auth?.id)
const personalElo = computed(() => {
  if (!eloStore.personalElo) return null

  return {
    x01: eloStore.personalElo.x01,
    cricket: eloStore.personalElo.cricket,
    killer: eloStore.personalElo.killer,
    rtc: eloStore.personalElo.rtc,
    skovhugger: eloStore.personalElo.skovhugger,
  } satisfies Record<GameType, number | null>
})

const x01Legs = computed(() => legs.value.filter((leg) => leg.type == 'x01'))
const x01Visits = computed(() => x01Legs.value.map((leg) => leg.visits).flat())

const rtcLegs = computed(() => legs.value.filter((leg) => leg.type == 'rtc'))
const rtcVisitsDartboard = computed(() =>
  rtcLegs.value.map((leg) => leg.visits).flat()
)

onMounted(() => {
  setLastDays(30)
  fetchTournamentGames()
})

const legs = computed(() => {
  return statsStore.legs.filter((leg) => {
    const time = new Date(leg.createdAt).getTime()
    return (
      (!startDate.value || new Date(startDate.value).getTime() <= time) &&
      (!endDate.value || time <= new Date(endDate.value).getTime())
    )
  })
})

const gameMap = computed(() => {
  return new Map(statsStore.games.map((game) => [game.id, game]))
})

const numberOfGamesDataset = computed(() => {
  if (statsStore.loading) return []
  return Object.entries(GameTypeNames).map(([key, name]) => {
    let y = 1
    return {
      label: name,
      data: statsStore
        .getStats(key as GameType)
        .filter((s) => s.legs.userId == userId.value)
        .map((stat) => ({ x: new Date(stat.legs.createdAt), y: y++ })),
    }
  })
})

// Everything about the tournaments is from the point of view of the user.
const tournamentHistory = computed(() => {
  if (statsStore.loading) return []
  return getTournamentHistory(
    statsStore.legs,
    statsStore.games,
    tournamentStore.tournaments
  )
})

const tournamentPeriods = [
  { text: '3 months', months: 3 },
  { text: '6 months', months: 6 },
  { text: '1 year', months: 12 },
  { text: 'All', months: null },
] as const
const tournamentMonths = ref<number | null>(null)

const shownTournaments = computed(() =>
  getEntriesSince(tournamentHistory.value, tournamentMonths.value)
)

const tournamentGames = ref<
  {
    tournamentId: string | null
    result: string[]
    createdAt: string
    players: string[]
  }[]
>([])
const tournamentGamesLoaded = ref(false)

// How far the user got in each tournament. The games of everybody are needed
// for this, since who a player meets depends on how the others did.
const fetchTournamentGames = async () => {
  await tournamentStore.fetchTournaments()
  const ids = tournamentStore.tournaments.map((t) => t.id)
  if (ids.length) {
    const response = await supabase
      .from('games')
      .select('tournamentId, result, createdAt, players')
      .in('tournamentId', ids)
    tournamentGames.value = response.data ?? []
  }
  tournamentGamesLoaded.value = true
}

const tournamentResults = computed(() => {
  const results = new Map<string, TournamentResult>()
  if (!tournamentGamesLoaded.value || !userId.value) return results
  for (const tournament of tournamentStore.tournaments) {
    const result = getTournamentResult(
      tournament,
      tournamentGames.value.filter((g) => g.tournamentId == tournament.id),
      userId.value
    )
    if (result) results.set(tournament.id, result)
  }
  return results
})

const stageCounts = computed(() =>
  countStages(
    shownTournaments.value.flatMap((entry) => {
      const result = tournamentResults.value.get(entry.tournamentId)
      return result ? [result] : []
    })
  )
)

const stageStats = computed(() => [
  { label: 'Played', value: stageCounts.value.tournaments },
  { label: 'Won', value: stageCounts.value.winner },
  { label: 'Finals', value: stageCounts.value.final },
  { label: 'Semis', value: stageCounts.value.semiFinal },
  { label: 'Quarters', value: stageCounts.value.quarterFinal },
])

const tournamentMetrics: {
  title: string
  getY: (entry: TournamentHistoryEntry) => number | null
  unit: string
}[] = [
  { title: 'Game Average', getY: (t) => t.average, unit: 'points' },
  { title: 'First 9 Average', getY: (t) => t.first9Average, unit: 'points' },
  {
    title: 'Checkout %',
    getY: (t) => t.checkoutPercent,
    unit: 'percentage points',
  },
]

// One chart for each metric: a point for every tournament, and the line that
// fits them best when there are enough of them.
const tournamentCharts = computed(() =>
  tournamentMetrics.map(({ title, getY, unit }) => {
    const points = shownTournaments.value.flatMap((entry) => {
      const y = getY(entry)
      return y == null ? [] : [{ x: entry.date, y }]
    })
    const trend = getTrendLine(points)
    const datasets: ChartDataset<'line', Point[]>[] = [
      {
        label: title,
        data: points,
        borderColor: 'rgb(19, 221, 97)',
        backgroundColor: 'rgb(19, 221, 97)',
      },
    ]
    if (trend) {
      datasets.push({
        label: 'Trend',
        data: [trend.start, trend.end],
        borderColor: 'rgba(255, 255, 255, 0.7)',
        backgroundColor: 'rgba(255, 255, 255, 0.7)',
        borderDash: [8, 6],
        borderWidth: 2,
        pointRadius: 0,
      })
    }
    const change = trend
      ? `${trend.perMonth > 0 ? '+' : ''}${trend.perMonth.toFixed(1)}`
      : ''
    return {
      title,
      datasets,
      trendText: trend
        ? `Trend: ${change} ${unit} per month`
        : `A trend needs at least ${MIN_TREND_POINTS} tournaments with a value.`,
    }
  })
)

const dartboardChartTypeMap: Record<string, GameType> = {
  X01: 'x01',
  'Round the Clock': 'rtc',
}
</script>
