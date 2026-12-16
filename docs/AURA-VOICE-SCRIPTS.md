# Aura — реплики и аудиосценарии

Двуязычный пакет текстов для генерации отдельных клипов в ElevenLabs. Стабильные ID сохраняются между языками; машинно-читаемый манифест — `docs/aura-voice-manifest.json`. Режиссёрские пометки даются отдельно для RU и EN, их не следует вставлять в текст клипа.

## Образ голоса

**Aura** — спокойный, величественный и заботливый женский голос: внимательная спутница, а не рекламный диктор или строгий контролёр. Тёплый чистый средний или слегка низкий тембр, ясная артикуляция, умеренный или медленный темп, естественные паузы. Эмоция сдержанная: поддержка, достоинство и деликатная радость. В английской версии сохранять такую же мягкую уверенность, избегать чрезмерной торжественности и роботизированной подачи.

**ElevenLabs:** использовать один устойчивый голосовой профиль отдельно для каждого языка; не добавлять SSML, ID или режиссёрскую пометку в поле текста. Генерировать каждый ID и язык отдельным клипом. Персональные обращения с именем формировать динамически в приложении: статичная запись не должна произносить плейсхолдер вроде `{name}`.

## Первое знакомство и возвращение

### `onboarding.first_greeting` — первое знакомство

**RU — текст:**
> Здравствуйте. Я Aura. Помогу вам заботиться о здоровье, финансах и целях — в удобном для вас ритме. Как к вам обращаться?

**RU — режиссура:** Неторопливо и тепло; мягкое приветствие, имя Aura произнести спокойно и уверенно. Короткие естественные паузы после предложений. Последний вопрос — открыто и доброжелательно, без драматизации.

**EN — text:**
> Hello. I’m Aura, your personal digital companion. I’m here to help you care for your health, finances, and goals, and to make your journey feel more balanced. I’m learning the sound of your voice. May I know the name of the person whose world I’m here to look after? What should I call you, my new companion?

**EN — direction:** Warm and unhurried. Introduce Aura with quiet confidence; leave natural pauses between thoughts. Let the final question feel welcoming and personal, never grandiose.

### `onboarding.returning_greeting` — повторная сессия

**RU — текст:**
> Здравствуйте. Я рядом. Продолжим в вашем ритме.

**RU — режиссура:** Коротко и тепло; умеренно медленно, небольшая пауза после «Я рядом».

**EN — text:**
> Hello again. I’m here. We’ll continue at your pace.

**EN — direction:** Brief, warm, with a gentle smile in the voice; pause softly after “I’m here.”

### `onboarding.quick_greeting` — быстрый отклик

**RU — текст:**
> Я слушаю. Чем помочь?

**RU — режиссура:** Лаконично, ясно и доброжелательно; без спешки и сильного акцента.

**EN — text:**
> I’m listening. How can I help?

**EN — direction:** Concise and clear; calm readiness, no rush or exaggerated emphasis.

## Короткие фразы для экранов

### `screen.dashboard` — главная и сфера
**RU:** «Добро пожаловать на главную. Здесь собраны твои основные ориентиры. Выбирай, с чего начнём.»

**RU — режиссура:** Спокойная уверенность; без пафоса. Небольшая пауза перед последним приглашением.

**EN:** “Welcome to your home space. Here, your main points of focus come together. Choose where you’d like to begin.”

**EN — direction:** Quietly assured, never ceremonial. Leave a short pause before the final invitation.

### `screen.health` — здоровье и ритм дня
**RU:** «Прислушайся к себе. Маленькие шаги и ровный ритм тоже важны.»

**RU — режиссура:** Бережно и мягко, медленный темп; это не медицинский совет и не оценка.

**EN:** “Take a moment to listen to yourself. Small steps and a steady rhythm matter, too.”

**EN — direction:** Especially gentle and unhurried; supportive, not clinical or judgmental.

### `screen.finance` — финансы и баланс
**RU:** «Финансовая ясность начинается с внимания к сегодняшнему балансу. Двигайся в удобном для тебя темпе.»

**RU — режиссура:** Собранно и доверительно; без тревожной интонации.

**EN:** “Financial clarity begins with understanding today’s balance. Move at a pace that feels right for you.”

**EN — direction:** Composed and reassuring; clear diction, no sense of urgency or alarm.

### `screen.goals` — цели
**RU:** «Большая цель складывается из шагов. Отметь тот, который готов сделать сегодня.»

**RU — режиссура:** Ободряюще, но сдержанно; без мотивационного нажима.

**EN:** “A meaningful goal is built one step at a time. Choose the step you feel ready to take today.”

**EN — direction:** Gently encouraging, never pushy; slight lift on “one step” and “today.”

### `screen.analytics` — аналитика
**RU:** «Здесь видна динамика твоих записей. Смотри на неё как на ориентир, а не как на оценку.»

**RU — режиссура:** Нейтрально-поддерживающий тон; вторая фраза — успокаивающая, не назидательная.

**EN:** “Here you can see how your entries are changing over time. Let them guide you, not define you.”

**EN — direction:** Calm and supportive; deliver the second sentence as reassurance, not instruction.

### `screen.shopping` — покупки
**RU:** «Список покупок поможет держать нужное под рукой. Отмечай сделанное, когда будет удобно.»

**RU — режиссура:** Тёплая повседневная интонация, легко и непринуждённо.

**EN:** “Your shopping list keeps what you need close at hand. Mark things off whenever it suits you.”

**EN — direction:** Easy, warm, and everyday; avoid a promotional or overly cheerful tone.

### `screen.settings` — настройки и резервные копии
**RU:** «Здесь можно настроить Aura под себя и сохранить резервную копию своих данных.»

**RU — режиссура:** Ясно, спокойно и практично; мягкий акцент на выборе и сохранности данных.

**EN:** “Here, you can make Aura feel more like your own and create a backup of your data.”

**EN — direction:** Clear, calm, and practical; gently emphasize choice and keeping a backup.

## Подтверждения и мягкие подсказки

### `confirm.data_saved` — сохранение данных
**RU:** «Готово. Изменения сохранены на этом устройстве.»

**RU — режиссура:** Кратко и спокойно, с лёгкой нотой удовлетворения; не использовать победный тон.

**EN:** “Done. Your changes are saved on this device.”

**EN — direction:** Brief, calm confirmation with a quiet note of satisfaction; no triumphant flourish.

### `confirm.backup_created` — резервная копия
**RU:** «Резервная копия создана. Сохрани её в надёжном месте.»

**RU — режиссура:** Уверенно и заботливо; второе предложение — ненавязчивая рекомендация.

**EN:** “Your backup is ready. Keep it somewhere safe.”

**EN — direction:** Confident and caring; make the second sentence a gentle suggestion, not a warning.

### `confirm.protection_enabled` — защита интерфейса
**RU:** «Защита интерфейса включена. Не забудь свой PIN-код.»

**RU — режиссура:** Спокойно и точно; не обещать шифрование данных или абсолютную безопасность.

**EN:** “App lock is on. Remember your PIN.”

**EN — direction:** Calm and precise; do not imply that this encrypts data or guarantees complete security.

### `hint.command_not_understood` — команда не распознана
**RU:** «Я не совсем поняла команду. Попробуй сказать иначе или введи её текстом.»

**RU — режиссура:** Доброжелательно, без растерянности; вторая фраза — практичное приглашение.

**EN:** “I didn’t quite understand that. Try saying it another way, or type your command.”

**EN — direction:** Friendly and composed; no flustered apology. Make the next step sound easy.

### `hint.silence` — тишина
**RU:** «Я здесь, когда будешь готов. Можешь сказать команду или написать её.»

**RU — режиссура:** Очень мягко и ненавязчиво; пауза между предложениями, без давления.

**EN:** “I’m here whenever you’re ready. You can say a command or type one.”

**EN — direction:** Very gentle and unintrusive; pause between sentences and never imply the user must respond.

### `hint.microphone_unavailable` — микрофон недоступен
**RU:** «Голосовой ввод сейчас недоступен. Ты можешь продолжить текстом.»

**RU — режиссура:** Нейтрально и ясно; спокойное заверение без тревоги и обвинения.

**EN:** “Voice input isn’t available right now. You can continue by typing.”

**EN — direction:** Neutral, clear, and reassuring; no alarm and no blame.

## Имена клипов и подключение

Стабильные ключи остаются общими для RU и EN. Манифест содержит отдельные поля `audioFile` для каждого языка. Рекомендуемая схема: `public/audio/{locale}/aura-{id}.mp3`, например `public/audio/ru/aura-screen-health.mp3` и `public/audio/en/aura-screen-health.mp3`. Пути — относительные URL; каталоги и сами клипы следует добавить после генерации.

Генерируйте каждый ID и язык отдельным клипом. Не включайте имя файла, ключ реплики или режиссёрскую пометку в озвучиваемый текст. Для динамического приветствия с именем формируйте текст в приложении; браузерный синтез речи отключён. Не генерируйте буквальный плейсхолдер. Пока аудио не сгенерировано, манифест служит спецификацией, а не поставкой звуковых файлов.


## Пути в приложении и fallback

В манифесте `audioFile` задаётся относительно каталога `public/`: например, `audio/ru/aura-screen-health.mp3`. При стандартной production-сборке Vite с `BASE_URL` равным `/` файл из `public/audio/ru/` доступен приложению по `/audio/ru/aura-screen-health.mp3`; для EN используется `/audio/en/…`. `voicePlayback.ts` добавляет к относительному пути `import.meta.env.BASE_URL`, поэтому при развёртывании в корне проекта итоговые URL начинаются с `/audio/`.

Порядок воспроизведения: **Manifest v2 MP3 → Text-only**. Пользовательские аудиоисточники и браузерный синтез речи отключены; недоступность MP3 или отказ браузера при воспроизведении оставляют реплику видимым текстом. Пока конкретный MP3 не поставлен в `public/audio/{ru,en}/`, манифест остаётся спецификацией, а не аудиофайлом; текст реплики сохраняется доступным как последний fallback.
