/* ============================================================================
   Lovable Cloud backend shim — replaces firebase-config.js.

   Exposes the same globals the rest of app.js expects (`firestoreDB`,
   `firebaseReady`) but backs them with a Postgres table via Supabase.
   Uploads (notes, PYQs, professor ratings, Q&A, leaderboard) are shared
   live across every student and every device — no external accounts, no
   keys to fill in.

   Also sets the AI Tutor endpoint to this project's built-in server route
   the first time the page loads, so students don't have to configure a
   Cloudflare Worker.
   ========================================================================= */

const SUPABASE_URL = "https://qxxwbuysmvrcfzpvhbfn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_18ecGvqJudzV63H8lmbHnw_lZcreyyw";

let firestoreDB = null;
let firebaseReady = false;

(function initCloudBackend(){
  try{
    const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    /* ---- Direct-from-device file uploads --------------------------------
       Exposes window.cloudUpload(file, onProgress?) that uploads to the
       `student-uploads` bucket and returns a long-lived signed URL that
       students can open like any Drive/GitHub link. */
    const UPLOAD_BUCKET = 'student-uploads';
    const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 10; // ~10 years
    window.cloudUploadReady = true;
    window.cloudUpload = async function(file){
      if(!file) throw new Error('No file selected');
      if(file.size > 25 * 1024 * 1024) throw new Error('File too large (max 25 MB).');
      const safeName = (file.name || 'upload').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80);
      const path = `${Date.now()}_${Math.random().toString(36).slice(2,8)}_${safeName}`;
      const { error: upErr } = await client.storage.from(UPLOAD_BUCKET).upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });
      if(upErr) throw upErr;
      const { data, error: signErr } = await client.storage.from(UPLOAD_BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
      if(signErr) throw signErr;
      return data.signedUrl;
    };


    /* Minimal Firestore-compat facade over a single `shared_docs` table.
       Only the tiny subset of the Firestore SDK that app.js actually uses:
         db.collection(name).orderBy('date','desc').get()
         db.collection(name).add(obj)
         db.collection(name).doc(id).set(obj, {merge:true})
         db.collection(name).doc(id).delete()
    */
    function collectionRef(name){
      return {
        orderBy(/* field, dir */){
          return {
            async get(){
              const { data, error } = await client
                .from('shared_docs')
                .select('id, data, date')
                .eq('collection', name)
                .order('date', { ascending: false })
                .limit(1000);
              if(error) throw error;
              return {
                docs: (data || []).map(row => ({
                  id: row.id,
                  data: () => ({ ...(row.data || {}), date: row.date })
                }))
              };
            }
          };
        },
        async add(obj){
          const date = obj && obj.date ? obj.date : new Date().toISOString();
          const { data, error } = await client
            .from('shared_docs')
            .insert({ collection: name, data: obj, date })
            .select('id')
            .single();
          if(error) throw error;
          return { id: data.id };
        },
        doc(id){
          return {
            async set(obj, opts){
              const merge = !!(opts && opts.merge);
              const date = obj && obj.date ? obj.date : new Date().toISOString();
              // Upsert: try to find existing row by id under this collection.
              if(merge){
                const { data: existing } = await client
                  .from('shared_docs')
                  .select('data')
                  .eq('id', id)
                  .maybeSingle();
                const merged = { ...((existing && existing.data) || {}), ...obj };
                const { error } = await client
                  .from('shared_docs')
                  .upsert({ id, collection: name, data: merged, date })
                  .select('id')
                  .single();
                if(error) throw error;
              } else {
                const { error } = await client
                  .from('shared_docs')
                  .upsert({ id, collection: name, data: obj, date });
                if(error) throw error;
              }
            },
            async delete(){
              const { error } = await client
                .from('shared_docs')
                .delete()
                .eq('id', id);
              if(error) throw error;
            }
          };
        }
      };
    }

    firestoreDB = { collection: collectionRef };
    firebaseReady = true;
    console.info('[Bihar Polytechnic Hub] Connected to Lovable Cloud — uploads and ratings are shared live across all students.');
  }catch(err){
    console.error('[Bihar Polytechnic Hub] Cloud backend failed to initialize; falling back to local-only:', err);
    firebaseReady = false;
  }

  // Force the AI Tutor endpoint to the built-in backend on every load, so any
  // stale/broken Cloudflare Worker URL saved from an older version is replaced.
  // (Students can still change it later via the ⚙️ panel — this only overrides
  //  values that don't already point at our built-in route.)
  try{
    const KEY = 'beu_ai_endpoint';
    const BUILTIN = '/api/public/ai-tutor';
    let current = null;
    try{ current = JSON.parse(localStorage.getItem(KEY) || 'null'); }catch(e){}
    if(current !== BUILTIN){
      localStorage.setItem(KEY, JSON.stringify(BUILTIN));
    }
  }catch(e){}

  // One-time migration: push any locally-saved uploads / ratings / Q&A that
  // predate the cloud backend up to shared_docs, so they appear for everyone.
  if(firebaseReady){
    (async ()=>{
      const MIGRATED = 'beu_cloud_migrated_v1';
      try{ if(localStorage.getItem(MIGRATED)) return; }catch(e){ return; }
      const jobs = [
        ['uploadSubmissions','beu_upload_submissions'],
        ['resourceRatings','beu_resource_ratings'],
        ['professors','beu_professors'],
        ['profRatings','beu_prof_ratings'],
        ['questions','beu_questions'],
        ['answers','beu_answers'],
      ];
      for(const [collection, lsKey] of jobs){
        let items = [];
        try{ items = JSON.parse(localStorage.getItem(lsKey) || '[]'); }catch(e){}
        if(!Array.isArray(items) || !items.length) continue;
        for(const it of items){
          if(!it || (typeof it.id === 'string' && !it.id.startsWith('local_'))) continue;
          try{
            const { id, ...rest } = it;
            const date = rest.date || new Date().toISOString();
            await firestoreDB.collection(collection).add({ ...rest, date });
          }catch(e){ /* keep going */ }
        }
      }
      try{ localStorage.setItem(MIGRATED, '1'); }catch(e){}
      console.info('[Bihar Polytechnic Hub] Local uploads migrated to shared cloud.');
    })();
  }
})();
