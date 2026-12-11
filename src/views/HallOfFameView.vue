<template>
  <button id="back" @click="router.push({ name: 'tournament-lobby' })">
    Back
  </button>

  <h2>Hall of fame</h2>
  <p>
    A-turnering: 3 points for the winner, 2 for the finalist and 1 for each
    semi-finalist. B-turnering gives half. Gruppespill gives no points.
  </p>

  <h3>Semester</h3>
  <div class="row">
    <button
      v-for="option in partOptions"
      :key="option.part"
      style="flex: 1"
      :class="{ primary: part == option.part }"
      @click="part = option.part"
    >
      {{ option.label }}
    </button>
  </div>
  <div v-if="part != 'all' && years.length > 1" class="row">
    <button
      v-for="y in years"
      :key="y"
      style="flex: 1"
      :class="{ primary: year == y }"
      @click="year = y"
    >
      {{ y }}/{{ String((y + 1) % 100).padStart(2, '0') }}
    </button>
  </div>
  <div class="row">
    <button
      v-for="option in stageOptions"
      :key="option.label"
      style="flex: 1"
      :class="{ primary: stage == option.stage }"
      @click="stage = option.stage"
    >
      {{ option.label }}
    </button>
  </div>
  <h3>{{ periodLabel(period) }}</h3>

  <p v-if="loaded && table.length == 0">
    No finished A-turnering or B-turnering in this period.
  </p>
  <table v-else style="width: 100%; text-align: center">
    <thead>
      <tr>
        <th>#</th>
        <th style="text-align: left">Player</th>
        <th>Pts</th>
        <template v-if="stage === undefined">
          <th title="Wins in A-turnering">W A</th>
          <th title="Wins in B-turnering">W B</th>
        </template>
        <th v-else title="Wins">W</th>
        <th title="Finals">F</th>
        <th title="Semi-finals">SF</th>
        <th title="Tournaments">T</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="(row, i) in table"
        :key="row.id"
        :style="{
          fontWeight:
            row.id == usersStore.getCurrentUser?.id ? 'bold' : 'normal',
        }"
      >
        <td>{{ i > 0 && samePlace(i) ? '' : i + 1 }}</td>
        <td style="text-align: left">
          {{ stringMaxLength(displayName(row.id), 16) }}
        </td>
        <td>{{ row.points }}</td>
        <template v-if="stage === undefined">
          <td>{{ row.winsA }}</td>
          <td>{{ row.winsB }}</td>
        </template>
        <td v-else>{{ row.wins }}</td>
        <td>{{ row.finals }}</td>
        <td>{{ row.semis }}</td>
        <td>{{ row.tournaments }}</td>
      </tr>
    </tbody>
  </table>

  <template v-if="champions.length">
    <h3>Winners</h3>
    <div v-for="champion in champions" :key="champion.tournamentId">
      👑 {{ displayName(champion.championId) }}
      <span style="opacity: 0.6">
        · {{ champion.name }},
        {{ new Date(champion.date).toLocaleDateString() }}
      </span>
    </div>
  </template>
  <h3>Awards</h3>
  <button v-if="!awardsShown" @click="showAwards">
    Show awards for {{ periodLabel(period) }}
  </button>
  <template v-else>
    <p v-if="awardsLoading">Loading..</p>
    <p v-else-if="awards.length == 0">
      No 501 legs in this period for the chosen tournaments.
    </p>
    <template v-else>
      <table style="width: 100%">
        <tbody>
          <tr v-for="award in awards" :key="award.key">
            <td style="text-align: left">{{ award.title }}</td>
            <td style="text-align: right">
              {{
                award.winners
                  .map((id) => stringMaxLength(displayName(id), 14))
                  .join(', ')
              }}
              <span style="opacity: 0.6">· {{ formatAward(award) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p style="font-size: 0.85em; opacity: 0.7">
        From the 501 legs of
        {{ stage ? STAGE_NAMES[stage] : 'A-turnering and B-turnering' }}
        in this period. The Gruppespill and other tournaments do not count. Most
        tournaments counts every tournament played, whatever the start score.
        The average needs at least {{ MIN_AVERAGE_LEGS }} legs. Players with the
        same best value share an award.
      </p>
    </template>
  </template>
  <button
    v-if="table.length"
    :disabled="exporting"
    style="margin-top: 1em"
    @click="onExportInstagram"
  >
    {{ exporting ? 'Making images...' : 'Export for Instagram' }}
  </button>
  <p v-if="table.length" style="font-size: 0.85em; opacity: 0.7">
    Makes a picture of the table for {{ periodLabel(period) }}. Show the awards
    first to get a second picture with those.
  </p>
  <p v-if="unmatchedNames.length" style="opacity: 0.6">
    Not matched to a player in the app: {{ unmatchedNames.join(', ') }}. To
    connect a name, add it to PLAYER_ALIASES in
    <code>src/data/historicResults.ts</code>.
  </p>
  <br />
  <br />
</template>

<script lang="ts" setup>
import {
  academicYear,
  availableYears,
  getChampions,
  getHallOfFame,
  groupGamesByTournament,
  Period,
  periodLabel,
  periodRange,
  TournamentLike,
} from '@/functions/hallOfFame'
import { HISTORIC_RESULTS, PLAYER_ALIASES } from '@/data/historicResults'
import { matchUserId } from '@/functions/playerNames'
import {
  AwardLeg,
  formatAward,
  getAwardsFromLegs,
  legsOfStages,
  MIN_AVERAGE_LEGS,
} from '@/functions/awards'
import { downloadImage, renderPoster } from '@/functions/posterImage'
import { buildRecapPosters } from '@/functions/recapPoster'
import { stringMaxLength } from '@/functions/string'
import { TournamentGame } from '@/functions/tournament'
import { parseStage, STAGE_PREFIX } from '@/functions/tournamentName'
import Prompt from '@/components/Prompt.vue'
import { router } from '@/router'
import { useModalStore } from '@/stores/modal'
import { useAuthStore } from '@/stores/auth'
import { useLoadingStore } from '@/stores/loading'
import { useUsersStore } from '@/stores/users'
import { supabase } from '@/supabase'
import { computed, onMounted, ref, watch } from 'vue'

const usersStore = useUsersStore()

type Part = 'autumn' | 'spring' | 'year' | 'all'
const partOptions: { part: Part; label: string }[] = [
  { part: 'autumn', label: 'Autumn' },
  { part: 'spring', label: 'Spring' },
  { part: 'year', label: 'Whole year' },
  { part: 'all', label: 'All time' },
]

const stageOptions: { label: string; stage: 'a' | 'b' | undefined }[] = [
  { label: 'A + B', stage: undefined },
  { label: 'A-turnering', stage: 'a' },
  { label: 'B-turnering', stage: 'b' },
]
const stage = ref<'a' | 'b' | undefined>(undefined)
const STAGE_NAMES = { a: 'A-turnering', b: 'B-turnering' }

const tournaments = ref<TournamentLike[]>([])
const games = ref<(TournamentGame & { tournamentId: string | null })[]>([])
const loaded = ref(false)

const part = ref<Part>('year')
const year = ref(academicYear(new Date()) ?? new Date().getFullYear())

const PAGE = 1000

onMounted(async () => {
  await useAuthStore().getSession()
  useLoadingStore().loading = true

  const tournamentResponse = await supabase.from('tournaments').select('*')
  tournaments.value = (tournamentResponse.data ?? []) as TournamentLike[]

  // Supabase returns at most 1000 rows per request, so read page by page.
  const all: typeof games.value = []
  for (let from = 0; ; from += PAGE) {
    const response = await supabase
      .from('games')
      .select('tournamentId, result, createdAt, players')
      .not('tournamentId', 'is', null)
      .order('createdAt')
      .range(from, from + PAGE - 1)
    all.push(...(response.data ?? []))
    if ((response.data?.length ?? 0) < PAGE) break
  }
  games.value = all

  // Start on the latest season that has a tournament.
  const latest = availableYears(tournaments.value, HISTORIC_RESULTS).at(0)
  if (latest !== undefined) year.value = latest

  loaded.value = true
  useLoadingStore().loading = false
})

const years = computed(() =>
  availableYears(tournaments.value, HISTORIC_RESULTS)
)

const period = computed<Period>(() =>
  part.value == 'all' ? { part: 'all' } : { part: part.value, year: year.value }
)

const gamesByTournament = computed(() => groupGamesByTournament(games.value))

// Older results are written with names. A name that matches a player of the
// app is counted as that player, any other name is kept as it is written.
const NAME_PREFIX = 'name:'
const resolve = (name: string) =>
  matchUserId(name, usersStore._users, PLAYER_ALIASES) ?? NAME_PREFIX + name

const displayName = (id: string) =>
  id.startsWith(NAME_PREFIX)
    ? id.slice(NAME_PREFIX.length)
    : usersStore.getName(id)

const unmatchedNames = computed(() => {
  const names = HISTORIC_RESULTS.flatMap((r) => [
    ...(r.winner ? [r.winner] : []),
    ...(r.finalists ?? []),
    ...(r.semis ?? []),
  ])
  return [...new Set(names)].filter((n) => resolve(n).startsWith(NAME_PREFIX))
})

const table = computed(() =>
  getHallOfFame(
    tournaments.value,
    gamesByTournament.value,
    period.value,
    HISTORIC_RESULTS,
    resolve,
    stage.value
  )
)

const champions = computed(() =>
  getChampions(
    tournaments.value,
    gamesByTournament.value,
    HISTORIC_RESULTS,
    resolve
  ).filter(
    (champion) => stage.value === undefined || champion.stage == stage.value
  )
)

// The awards are made from the legs of the period. That is a lot of data, so
// they are only loaded when asked for.
const awardsShown = ref(false)
const awardsLoading = ref(false)
const awardLegs = ref<AwardLeg[]>([])
let awardsRequest = 0

const loadAwards = async () => {
  const current = ++awardsRequest
  awardsLoading.value = true
  const [from, to] =
    period.value.part == 'all'
      ? [new Date(0), new Date(4102444800000)]
      : periodRange(period.value)

  const loadedLegs: AwardLeg[] = []
  for (let start = 0; ; start += PAGE) {
    const response = await supabase
      .from('legs')
      .select(
        'userId, finish, type, typeAttributes, visits, games!inner(tournamentId)'
      )
      .eq('type', 'x01')
      .not('games.tournamentId', 'is', null)
      .gte('createdAt', from.toISOString())
      .lt('createdAt', to.toISOString())
      .order('createdAt')
      .range(start, start + PAGE - 1)
    for (const row of response.data ?? []) {
      const games = row.games as unknown as { tournamentId: string | null }
      loadedLegs.push({
        ...(row as unknown as AwardLeg),
        tournamentId: games?.tournamentId ?? null,
      })
    }
    if ((response.data?.length ?? 0) < PAGE) break
  }

  // Ignore the answer if another period was chosen in the meantime.
  if (current != awardsRequest) return
  awardLegs.value = loadedLegs
  awardsLoading.value = false
}

const showAwards = () => {
  awardsShown.value = true
  loadAwards()
}
watch(period, () => {
  if (awardsShown.value) loadAwards()
})

// Only A-turnering and B-turnering give awards, or the one that is chosen
// with the buttons at the top.
const awards = computed(() => {
  const stages = new Map(
    tournaments.value.map((t) => [t.id, parseStage(t.name)])
  )
  return getAwardsFromLegs(
    legsOfStages(awardLegs.value, (id) => stages.get(id), stage.value)
  )
})

// A picture of the table, and of the awards if they have been loaded.
const exporting = ref(false)
const onExportInstagram = async () => {
  if (exporting.value || !table.value.length) return
  exporting.value = true
  try {
    const label = periodLabel(period.value)
    const pictures = buildRecapPosters(
      {
        title: label,
        subtitle: stage.value
          ? STAGE_PREFIX[stage.value]
          : `${STAGE_PREFIX.a} and ${STAGE_PREFIX.b}`,
        name: displayName,
      },
      table.value,
      awardsShown.value && !awardsLoading.value
        ? awards.value.map((award) => ({
            title: award.title,
            winners: award.winners,
            value: formatAward(award),
          }))
        : []
    )
    for (const [i, html] of pictures.entries()) {
      downloadImage(
        await renderPoster(html),
        `Hall of fame ${label} ${i + 1} of ${pictures.length}`
      )
    }
  } catch (error) {
    console.error(error)
    useModalStore().push(
      Prompt,
      {
        text: 'Could not make the images.',
        buttons: [{ text: 'Ok', onClick: () => useModalStore().pop() }],
      },
      {}
    )
  } finally {
    exporting.value = false
  }
}

// Players on the same points, wins, finals and semi-finals share a place.
const samePlace = (i: number) => {
  const a = table.value[i - 1]
  const b = table.value[i]
  return (
    a.points == b.points &&
    a.wins == b.wins &&
    a.finals == b.finals &&
    a.semis == b.semis
  )
}
</script>
