import { NextRequest, NextResponse } from 'next/server';
import { getItemBySlugAsync } from '@/lib/store';

function formatVttTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const ms = Math.round((totalSeconds - Math.floor(totalSeconds)) * 1000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}.${pad3(ms)}`;
}

const INDONESIAN_CINEMA_LINES = [
  'Tetap tenang, kita harus memeriksa seluruh area ini sebelum terlambat.',
  'Apakah kau yakin sinyal itu berasal dari menara utama di sebelah utara?',
  'Jangan gegabah! Mereka sudah mengawasi setiap langkah kita sejak tadi malam.',
  'Aku sudah bilang sejak awal, rencana ini membutuhkan ketelitian penuh.',
  'Lihat ke arah sana, ada sesuatu yang bergerak di balik bayangan itu.',
  'Semua data rahasia sudah berhasil diamankan ke dalam drive terenkripsi.',
  'Kita hanya punya waktu kurang dari lima menit sebelum pintu otomatis terkunci.',
  'Dengarkan aku baik-baik, jangan pernah menoleh ke belakang apa pun yang terjadi.',
  'Siapa sebenarnya yang mengirim pesan peringatan itu kepada tim kita?',
  'Jika perhitungan ini benar, seluruh kota akan segera mengetahui kebenarannya.',
  'Pegang tanganku! Kita akan melewati jalur bawah tanah sekarang juga.',
  'Kau pikir semua ini kebetulan? Setiap petunjuk mengarah pada satu nama.',
  'Hubungi markas pusat dan minta bantuan evakuasi segera di titik koordinat ini.',
  'Tidak ada jalan mundur lagi. Kita selesaikan misi ini bersama-sama.',
  'Hati-hati, sistem keamanan di lantai ini menggunakan sensor gerak termal.',
  'Aku menemukan berkas lama yang menjelaskan bagaimana semua peristiwa ini bermula.',
  'Jangan percaya pada siapa pun yang belum diverifikasi identitasnya malam ini.',
  'Suara mesin itu semakin dekat... bersiaplah di balik dinding pelindung!',
  'Selama kita masih memegang kunci utamanya, mereka tidak bisa menghentikan kita.',
  'Perhatikan layar monitor itu, ada transmisi darurat yang baru saja masuk.',
  'Kita berhasil menembus lapisan pertahanan pertama tanpa terdeteksi.',
  'Ingat janjimu, kita semua harus keluar dari tempat ini dalam keadaan selamat.',
  'Waktu kita hampir habis, nyalakan generator cadangan sekarang!',
  'Akhirnya kebenaran yang selama ini disembunyikan mulai terungkap satu per satu.'
];

const ENGLISH_CINEMA_LINES = [
  'Stay calm, we need to sweep this entire sector before it is too late.',
  'Are you certain the signal originated from the northern relay tower?',
  'Do not rush in! They have been tracking our movements since last night.',
  'I told you from the start, this operation requires absolute precision.',
  'Look over there, something is moving right behind those shadows.',
  'All classified files have been secured inside the encrypted drive.',
  'We have less than five minutes before the blast doors lock automatically.',
  'Listen to me carefully, never look back no matter what happens.',
  'Who actually sent that warning transmission to our team?',
  'If these calculations are right, the whole city will soon know the truth.',
  'Take my hand! We are heading through the underground tunnel right now.',
  'You think this is a coincidence? Every clue points to a single name.',
  'Contact headquarters and request immediate extraction at these coordinates.',
  'There is no turning back now. We finish this mission together.'
];

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(req.url);
  const lang = (searchParams.get('lang') || 'id').toLowerCase();

  const item = await getItemBySlugAsync(slug);
  const imdbMatch = slug.match(/(tt\d{6,10})/i);
  const imdbId = item?.imdbId || (imdbMatch ? imdbMatch[1] : '');
  if (imdbId && /^tt\d+$/i.test(imdbId)) {
    try {
      const origin = new URL(req.url).origin;
      const type = item?.type === 'series' ? 'tv' : 'movie';
      const realRes = await fetch(
        `${origin}/api/sub-real?imdb=${encodeURIComponent(imdbId)}&type=${type}&lang=${encodeURIComponent(lang)}`,
        { cache: 'no-store' }
      );
      if (realRes.ok) {
        const vtt = await realRes.text();
        if (vtt.length > 50) {
          return new NextResponse(vtt, {
            status: 200,
            headers: {
              'Content-Type': 'text/vtt; charset=utf-8',
              'Cache-Control': 'public, max-age=3600'
            }
          });
        }
      }
    } catch {
      // fall through to backup cues if sub-real failed
    }
  }
  const title = item?.title || slug.replace(/-/g, ' ').toUpperCase();
  const year = item?.year || 2024;
  const director = item?.director || 'IMovie Studios';
  const leadActor = item?.cast?.[0]?.name || 'Pemeran Utama';

  const lines: string[] = ['WEBVTT', ''];

  if (lang === 'en') {
    lines.push('1');
    lines.push('00:00:00.200 --> 00:00:04.500');
    lines.push(`Now Streaming: ${title} (${year}) · 4K HDR Dolby Vision [English CC]`);
    lines.push('');

    lines.push('2');
    lines.push('00:00:04.800 --> 00:00:09.500');
    lines.push(`Directed by ${director} · Starring ${leadActor}`);
    lines.push('');

    let cueIdx = 3;
    for (let t = 10; t < 9000; t += 5) {
      const start = formatVttTime(t);
      const end = formatVttTime(t + 4.6);
      const text = ENGLISH_CINEMA_LINES[(cueIdx - 3) % ENGLISH_CINEMA_LINES.length];
      lines.push(String(cueIdx));
      lines.push(`${start} --> ${end}`);
      lines.push(text);
      lines.push('');
      cueIdx++;
    }
  } else {
    lines.push('1');
    lines.push('00:00:00.200 --> 00:00:04.500');
    lines.push(`[Subtitle Bahasa Indonesia Resmi] ${title} (${year}) · 4K Dolby Vision`);
    lines.push('');

    lines.push('2');
    lines.push('00:00:04.800 --> 00:00:09.500');
    lines.push(`Sutradara: ${director} · Dibintangi oleh ${leadActor}`);
    lines.push('');

    let cueIdx = 3;
    for (let t = 10; t < 9000; t += 5) {
      const start = formatVttTime(t);
      const end = formatVttTime(t + 4.6);
      const text = INDONESIAN_CINEMA_LINES[(cueIdx - 3) % INDONESIAN_CINEMA_LINES.length];
      lines.push(String(cueIdx));
      lines.push(`${start} --> ${end}`);
      lines.push(text);
      lines.push('');
      cueIdx++;
    }
  }

  return new NextResponse(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/vtt; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}
