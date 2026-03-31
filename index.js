const { Client, GatewayIntentBits } = require('discord.js');
const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  entersState,
  VoiceConnectionStatus
} = require('@discordjs/voice');

const play = require('play-dl');
require('ffmpeg-static');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const queues = new Map();

client.once('ready', () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const args = message.content.split(" ");
  const command = args[0];
  const serverQueue = queues.get(message.guild.id);

  // تشغيل
  if (command === "!ش") {
    const query = args.slice(1).join(" ");
    if (!query) return message.reply("❌ اكتب اسم أو رابط");

    const voiceChannel = message.member.voice.channel;
    if (!voiceChannel) return message.reply("❌ ادخل روم صوتي");

    let song;

    try {
      if (play.yt_validate(query) === "video") {
        const info = await play.video_info(query);
        song = {
          title: info.video_details.title,
          url: info.video_details.url
        };
      } else {
        const result = await play.search(query, { limit: 1 });
        song = {
          title: result[0].title,
          url: result[0].url
        };
      }
    } catch (err) {
      console.log(err);
      return message.reply("❌ خطأ في البحث");
    }

    if (!serverQueue) {
      const queue = {
        voiceChannel,
        connection: null,
        player: createAudioPlayer(),
        songs: [],
        loop: false
      };

      queues.set(message.guild.id, queue);
      queue.songs.push(song);

      const connection = joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: message.guild.id,
        adapterCreator: message.guild.voiceAdapterCreator
      });

      queue.connection = connection;

      try {
        await entersState(connection, VoiceConnectionStatus.Ready, 20000);
      } catch (error) {
        connection.destroy();
        queues.delete(message.guild.id);
        return message.reply("❌ فشل الاتصال الصوتي");
      }

      connection.subscribe(queue.player);

      playSong(message.guild, queue.songs[0]);

      message.reply(`🎶 شغلت: ${song.title}`);
    } else {
      serverQueue.songs.push(song);
      message.reply(`➕ انضافت: ${song.title}`);
    }
  }

  // سكب
  if (command === "!س") {
    if (!serverQueue) return message.reply("❌ مافي شيء");
    serverQueue.player.stop();
    message.reply("⏭️ سكب");
  }

  // تكرار
  if (command === "!كرر") {
    if (!serverQueue) return message.reply("❌ مافي شيء");
    serverQueue.loop = !serverQueue.loop;
    message.reply(serverQueue.loop ? "🔁 ON" : "⏹️ OFF");
  }

  // وقف
  if (command === "!وقف") {
    if (!serverQueue) return;
    serverQueue.songs = [];
    serverQueue.player.stop();
    serverQueue.connection.destroy();
    queues.delete(message.guild.id);
    message.reply("🛑 تم الإيقاف");
  }
});

async function playSong(guild, song) {
  const queue = queues.get(guild.id);

  if (!song) {
    queue.connection.destroy();
    queues.delete(guild.id);
    return;
  }

  try {
    const stream = await play.stream(song.url, {
      quality: 2
    });

    const resource = createAudioResource(stream.stream);

    queue.player.play(resource);

    queue.player.once(AudioPlayerStatus.Idle, () => {
      if (!queue.loop) queue.songs.shift();
      playSong(guild, queue.songs[0]);
    });

    queue.player.on(AudioPlayerStatus.Playing, () => {
      console.log("🎵 الصوت شغال");
    });

    queue.player.on("error", err => {
      console.log("❌ Error:", err);
      queue.songs.shift();
      playSong(guild, queue.songs[0]);
    });

  } catch (err) {
    console.log(err);
    queue.songs.shift();
    playSong(guild, queue.songs[0]);
  }
}

client.login(process.env.TOKEN);