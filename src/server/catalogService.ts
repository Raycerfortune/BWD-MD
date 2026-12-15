export interface PublicArchiveItem {
  id: string;
  title: string;
  creator: string;
  mediaType: 'video' | 'audio' | 'image' | 'texts';
  description: string;
  archiveUrl: string;
  directDownloadUrl?: string;
}

export async function searchInternetArchive(query: string, mediaType?: string): Promise<PublicArchiveItem[]> {
  const safeQuery = query.replace(/[^\w\s\-.:]/g, ' ').trim();
  if (!safeQuery) return [];

  const typeClause =
    mediaType && ['movies', 'audio', 'image', 'texts'].includes(mediaType)
      ? ` AND mediatype:${mediaType}`
      : ' AND mediatype:(movies OR audio OR image OR texts)';

  const searchUrl = new URL('https://archive.org/advancedsearch.php');
  searchUrl.searchParams.set('q', `(${safeQuery})${typeClause} AND licenseurl:*publicdomain*`);
  searchUrl.searchParams.append('fl[]', 'identifier');
  searchUrl.searchParams.append('fl[]', 'title');
  searchUrl.searchParams.append('fl[]', 'creator');
  searchUrl.searchParams.append('fl[]', 'mediatype');
  searchUrl.searchParams.append('fl[]', 'description');
  searchUrl.searchParams.set('rows', '12');
  searchUrl.searchParams.set('page', '1');
  searchUrl.searchParams.set('output', 'json');

  const resp = await fetch(searchUrl.toString(), {
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' },
  });

  if (!resp.ok) {
    throw new Error(`Public archive search failed (${resp.status}).`);
  }

  const data = (await resp.json()) as {
    response?: {
      docs?: Array<{
        identifier?: string;
        title?: string | string[];
        creator?: string | string[];
        mediatype?: string;
        description?: string | string[];
      }>;
    };
  };

  const docs = data.response?.docs ?? [];
  return docs
    .filter((d) => Boolean(d.identifier))
    .map((doc) => {
      const id = doc.identifier!;
      const rawType = doc.mediatype || 'texts';
      const mappedType: PublicArchiveItem['mediaType'] =
        rawType === 'movies'
          ? 'video'
          : rawType === 'audio'
            ? 'audio'
            : rawType === 'image'
              ? 'image'
              : 'texts';
      return {
        id,
        title: Array.isArray(doc.title) ? doc.title[0] : doc.title || id,
        creator: Array.isArray(doc.creator)
          ? doc.creator[0]
          : doc.creator || 'Public Domain Archive',
        mediaType: mappedType,
        description: (Array.isArray(doc.description)
          ? doc.description[0]
          : doc.description || 'Verified public-domain asset on Internet Archive.'
        ).slice(0, 220),
        archiveUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
      };
    });
}
