import { ns } from '../index';

/*
 * The Telegram heading is deliberately the same in all three languages: the user asked for the Kazakh
 * wording "Ынтымақтастық үшін" ("for cooperation") on the card. Only the sub-line is translated.
 */
const TG_TITLE = 'Ынтымақтастық үшін';

export default ns(
  {
    eyebrow: 'QR-экран',
    tg: {
      title: TG_TITLE,
      sub: 'За сотрудничеством',
      lead: 'Идеи, совместные проекты и вопросы — напишите автору проекта в Telegram.',
      hint: 'Наведите камеру телефона',
      alt: 'QR-код Telegram: @AIMLENGINEER1530',
    },
    site: {
      title: 'Откройте сайт',
      sub: 'TRUSS·50 — мост на 50 грамм',
      lead: 'Вращайте мост в 3D, играйте в Bridge Quest и считайте нагрузку.',
      hint: 'Наведите камеру телефона',
      alt: 'QR-код сайта проекта',
    },
    ctl: {
      full: 'На весь экран',
      exit: 'Выйти из режима экрана (Esc)',
      png: 'Скачать PNG',
      svg: 'Скачать SVG',
      copy: 'Копировать ссылку',
      copied: 'Ссылка скопирована',
      url: 'Адрес сайта в QR',
      urlHelp: 'Если сайт опубликован по другому адресу, впишите его — QR обновится.',
      bad: 'Нужен адрес вида https://…',
      downloads: 'Скачать QR',
      tgName: 'Telegram',
      siteName: 'Сайт',
      kiosk: 'Режим для интерактивного экрана',
    },
  },
  {
    eyebrow: 'QR screen',
    tg: {
      title: TG_TITLE,
      sub: 'For collaboration',
      lead: 'Ideas, joint projects and questions — message the project author on Telegram.',
      hint: 'Point your phone camera here',
      alt: 'Telegram QR code: @AIMLENGINEER1530',
    },
    site: {
      title: 'Open the website',
      sub: 'TRUSS·50 — the 50-gram bridge',
      lead: 'Spin the bridge in 3D, play Bridge Quest and work out the load.',
      hint: 'Point your phone camera here',
      alt: 'QR code of the project website',
    },
    ctl: {
      full: 'Full screen',
      exit: 'Leave screen mode (Esc)',
      png: 'Download PNG',
      svg: 'Download SVG',
      copy: 'Copy link',
      copied: 'Link copied',
      url: 'Website address in the QR',
      urlHelp: 'If the site is published at another address, type it here and the QR updates.',
      bad: 'An address like https://… is required',
      downloads: 'Download QR',
      tgName: 'Telegram',
      siteName: 'Website',
      kiosk: 'Interactive-display mode',
    },
  },
  {
    eyebrow: 'QR-экран',
    tg: {
      title: TG_TITLE,
      sub: 'Бірге жасайық!',
      lead: 'Идеялар, бірлескен жобалар және сұрақтар үшін жоба авторына Telegram-да жазыңыз.',
      hint: 'Телефон камерасын бағыттаңыз',
      alt: 'Telegram QR-коды: @AIMLENGINEER1530',
    },
    site: {
      title: 'Сайтты ашыңыз',
      sub: 'TRUSS·50 — 50 грамдық көпір',
      lead: 'Көпірді 3D-де айналдырыңыз, Bridge Quest ойнаңыз, жүктемені есептеңіз.',
      hint: 'Телефон камерасын бағыттаңыз',
      alt: 'Жоба сайтының QR-коды',
    },
    ctl: {
      full: 'Толық экран',
      exit: 'Экран режимінен шығу (Esc)',
      png: 'PNG жүктеу',
      svg: 'SVG жүктеу',
      copy: 'Сілтемені көшіру',
      copied: 'Сілтеме көшірілді',
      url: 'QR-дағы сайт мекенжайы',
      urlHelp: 'Сайт басқа мекенжайда жарияланса, оны осында жазыңыз — QR жаңарады.',
      bad: 'https://… түріндегі мекенжай қажет',
      downloads: 'QR жүктеу',
      tgName: 'Telegram',
      siteName: 'Сайт',
      kiosk: 'Интерактивті экран режимі',
    },
  },
);
