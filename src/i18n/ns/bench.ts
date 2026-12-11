import { ns } from '../index';

export default ns(
  {
    title: 'Виртуальный стенд',
    hint: 'Мост лежит на двух опорах, груз висит на крюке ребра посередине — как в опыте класса.',
    sec: { load: 'Нагрузка', env: 'Условия', gauge: 'Показания', chart: 'График «нагрузка — прогиб»', log: 'Журнал опыта' },
    load: {
      total: 'Общая масса груза', add: 'Добавить', remove: 'Снять', clear: 'Снять всё', plates: 'Блины',
      pos: 'Точка подвеса', rib: 'ребро {x} мм', free: 'Любое положение', offset: 'Смещение от оси', offsetNote: 'К краю: нагружена одна из двух ферм', center: 'по оси', edge: 'у края',
    },
    env: { temp: 'Температура', bracing: 'Верхние связи (+3,7 г)', exag: 'Усиление прогиба на экране', heatNote: 'Размягчение PETG при нагреве — оценка модели.' },
    gauge: {
      defl: 'Прогиб в середине', sigma: 'Напряжение в стержне', peak: 'Пик у узлов', status: 'Состояние',
      safe: 'Норма', caution: 'Предел', fail: 'Разрушение', short: 'Безопасно кратко', failure: 'Разрушение', long: 'Безопасно длительно', linear: 'Линейный изгиб',
      failed: 'Верхний пояс потерял устойчивость и ушёл вбок. Снимите груз, чтобы продолжить.',
    },
    chart: { x: 'Нагрузка, кг', y: 'Прогиб, мм', predicted: 'Расчёт', measured: 'Ваши точки', now: 'Сейчас' },
    log: {
      record: 'Записать точку', measured: 'Измеренный прогиб, мм', placeholder: 'например 1,4', saved: 'Точка записана в журнал',
      open: 'Открыть журнал', hint: 'Есть настоящий мост? Измерьте прогиб штангенциркулем или индикатором и запишите рядом с расчётом.',
    },
    ruler: 'Масштаб прогиба на экране ×{n}',
  },
  {
    title: 'Virtual test bench',
    hint: 'The bridge rests on two supports and the load hangs from the hook of the middle rib — as in the class experiment.',
    sec: { load: 'Load', env: 'Conditions', gauge: 'Readings', chart: 'Load–deflection graph', log: 'Experiment log' },
    load: {
      total: 'Total hanging mass', add: 'Add', remove: 'Remove', clear: 'Remove all', plates: 'Plates',
      pos: 'Hanging point', rib: 'rib at {x} mm', free: 'Any position', offset: 'Offset from the axis', offsetNote: 'Towards an edge: one of the two trusses takes more', center: 'centred', edge: 'at the edge',
    },
    env: { temp: 'Temperature', bracing: 'Top bracing (+3.7 g)', exag: 'On-screen deflection boost', heatNote: 'PETG softening with heat is a model estimate.' },
    gauge: {
      defl: 'Midspan deflection', sigma: 'Member stress', peak: 'Peak at joints', status: 'State',
      safe: 'Normal', caution: 'Limit', fail: 'Failure', short: 'Safe short-term', failure: 'Failure', long: 'Safe long-term', linear: 'Linear buckling',
      failed: 'The top chord lost stability and swayed sideways. Remove load to continue.',
    },
    chart: { x: 'Load, kg', y: 'Deflection, mm', predicted: 'Calculation', measured: 'Your points', now: 'Now' },
    log: {
      record: 'Record point', measured: 'Measured deflection, mm', placeholder: 'e.g. 1.4', saved: 'Point saved to the log',
      open: 'Open the log', hint: 'Have the real bridge? Measure the deflection with a caliper or dial gauge and record it next to the calculation.',
    },
    ruler: 'Deflection drawn ×{n} on screen',
  },
  {
    title: 'Виртуалды стенд',
    hint: 'Көпір екі тіректе жатыр, жүк ортадағы қабырғаның ілмегіне ілінеді — сынып тәжірибесіндегідей.',
    sec: { load: 'Жүктеме', env: 'Жағдайлар', gauge: 'Көрсеткіштер', chart: '«Жүктеме — иілу» графигі', log: 'Тәжірибе журналы' },
    load: {
      total: 'Жүктің жалпы массасы', add: 'Қосу', remove: 'Алу', clear: 'Барлығын алу', plates: 'Дискілер',
      pos: 'Ілу нүктесі', rib: '{x} мм қабырға', free: 'Кез келген орын', offset: 'Осьтен ығысу', offsetNote: 'Шетке қарай: екі фермадан біреуі көбірек жүк алады', center: 'ось бойынша', edge: 'шетінде',
    },
    env: { temp: 'Температура', bracing: 'Жоғарғы байланыстар (+3,7 г)', exag: 'Экрандағы иілуді үлкейту', heatNote: 'PETG-тің қызғанда жұмсаруы — модель бағасы.' },
    gauge: {
      defl: 'Ортасындағы иілу', sigma: 'Өзектегі кернеу', peak: 'Түйіндердегі шың', status: 'Күйі',
      safe: 'Қалыпты', caution: 'Шек', fail: 'Бұзылу', short: 'Қысқа мерзімге қауіпсіз', failure: 'Бұзылу', long: 'Ұзақ мерзімге қауіпсіз', linear: 'Сызықтық бүгілу',
      failed: 'Жоғарғы белдеу орнықтылығын жоғалтып, бүйірге қисайды. Жалғастыру үшін жүкті алыңыз.',
    },
    chart: { x: 'Жүктеме, кг', y: 'Иілу, мм', predicted: 'Есеп', measured: 'Сіздің нүктелеріңіз', now: 'Қазір' },
    log: {
      record: 'Нүктені жазу', measured: 'Өлшенген иілу, мм', placeholder: 'мысалы 1,4', saved: 'Нүкте журналға жазылды',
      open: 'Журналды ашу', hint: 'Нақты көпір бар ма? Иілуді штангенциркульмен немесе индикатормен өлшеп, есептің қасына жазыңыз.',
    },
    ruler: 'Экрандағы иілу ×{n} үлкейтілген',
  },
);
