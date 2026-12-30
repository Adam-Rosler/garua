// fbxdump: dump FBX skeleton animation / skinned mesh to a flat "named arrays" file (read by rbio.py). Uses ufbx (MIT).
//   fbxdump anim in.fbx out.bin [fps]      fbxdump mesh in.fbx out.bin
// record: char name[48], char type ('f','i','B'), u32 ndim, u32 dims[4], raw data
#include "ufbx.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
static FILE *F;
static void rec(const char *name, char type, int nd, unsigned a, unsigned b, unsigned c, unsigned d, const void *data) {
  char nm[48]; memset(nm, 0, 48); strncpy(nm, name, 47); fwrite(nm, 1, 48, F); fwrite(&type, 1, 1, F);
  unsigned h[5] = { (unsigned)nd, a, b, c, d }; fwrite(h, 4, 5, F);
  size_t n = 1; unsigned dd[4] = { a, b, c, d }; for (int i = 0; i < nd; i++) n *= dd[i];
  fwrite(data, type == 'B' ? 1 : 4, n, F);
}
static void names(ufbx_scene *s) {
  size_t L = 0; for (size_t i = 0; i < s->nodes.count; i++) L += s->nodes.data[i]->name.length + 1;
  char *b = malloc(L), *p = b; int *par = malloc(4 * s->nodes.count); int *typ = malloc(4 * s->nodes.count);
  for (size_t i = 0; i < s->nodes.count; i++) { ufbx_node *n = s->nodes.data[i]; memcpy(p, n->name.data, n->name.length); p += n->name.length; *p++ = '\n';
    par[i] = n->parent ? (int)n->parent->typed_id : -1; typ[i] = (int)n->attrib_type; }
  rec("node_names", 'B', 1, (unsigned)L, 0, 0, 0, b); rec("node_parent", 'i', 1, (unsigned)s->nodes.count, 0, 0, 0, par); rec("node_type", 'i', 1, (unsigned)s->nodes.count, 0, 0, 0, typ);
}
static void put_tr(float *o, ufbx_transform t) { o[0] = t.translation.x; o[1] = t.translation.y; o[2] = t.translation.z; o[3] = t.rotation.x; o[4] = t.rotation.y; o[5] = t.rotation.z; o[6] = t.rotation.w; o[7] = t.scale.x; o[8] = t.scale.y; o[9] = t.scale.z; }
static void put_m(float *o, ufbx_matrix m) { for (int c = 0; c < 4; c++) for (int r = 0; r < 3; r++) o[c * 3 + r] = (float)m.cols[c].v[r]; }
int main(int argc, char **argv) {
  if (argc < 4) return 2;
  ufbx_load_opts o = { 0 }; o.generate_missing_normals = true; ufbx_error e;
  ufbx_scene *s = ufbx_load_file(argv[2], &o, &e); if (!s) { fprintf(stderr, "load fail %s: %s\n", argv[2], e.description.data); return 1; }
  F = fopen(argv[3], "wb"); if (!F) return 1;
  float st[4] = { (float)s->settings.unit_meters, (float)s->settings.frames_per_second, (float)s->settings.axes.up, (float)s->settings.axes.front }; rec("settings", 'f', 1, 4, 0, 0, 0, st);
  names(s); size_t N = s->nodes.count;
  if (!strcmp(argv[1], "anim")) {
    double fps = argc > 4 ? atof(argv[4]) : 30; ufbx_anim_stack *a = s->anim_stacks.count ? s->anim_stacks.data[0] : NULL; ufbx_anim *an = a ? a->anim : s->anim;
    double t0 = a ? a->time_begin : 0, t1 = a ? a->time_end : 0; int fr = (int)floor((t1 - t0) * fps + 0.5) + 1; float ti[3] = { (float)t0, (float)t1, (float)fps }; rec("time", 'f', 1, 3, 0, 0, 0, ti);
    float *d = malloc(sizeof(float) * 10 * N * fr);
    for (int f = 0; f < fr; f++) for (size_t i = 0; i < N; i++) put_tr(d + (f * N + i) * 10, ufbx_evaluate_transform(an, s->nodes.data[i], t0 + f / fps));
    rec("trs", 'f', 3, fr, (unsigned)N, 10, 0, d);
    // which nodes have curves
    int *has = calloc(N, 4); if (a) for (size_t l = 0; l < a->layers.count; l++) { ufbx_anim_layer *la = a->layers.data[l]; for (size_t p = 0; p < la->anim_props.count; p++) { ufbx_element *el = la->anim_props.data[p].element; if (el->type == UFBX_ELEMENT_NODE) has[el->typed_id] |= (la->anim_props.data[p].prop_name.data[4] == 'T') ? 1 : (la->anim_props.data[p].prop_name.data[4] == 'R') ? 2 : 4; } }
    rec("animated", 'i', 1, (unsigned)N, 0, 0, 0, has);
  }
  float *loc = malloc(40 * N), *wor = malloc(48 * N); for (size_t i = 0; i < N; i++) { put_tr(loc + i * 10, s->nodes.data[i]->local_transform); put_m(wor + i * 12, s->nodes.data[i]->node_to_world); }
  rec("rest_trs", 'f', 2, (unsigned)N, 10, 0, 0, loc); rec("rest_world", 'f', 2, (unsigned)N, 12, 0, 0, wor);
  if (!strcmp(argv[1], "mesh")) {
    int mi = 0; for (size_t k = 0; k < s->meshes.count; k++) { ufbx_mesh *m = s->meshes.data[k]; if (!m->instances.count || !m->num_faces) continue; char nm[48];
      ufbx_node *mn = m->instances.data[0]; float g2w[12]; put_m(g2w, mn->geometry_to_world);
#define NM(x) (snprintf(nm, 48, "m%d_%s", mi, x), nm)
      rec(NM("name"), 'B', 1, (unsigned)mn->name.length, 0, 0, 0, mn->name.data); rec(NM("g2w"), 'f', 1, 12, 0, 0, 0, g2w);
      size_t T = 0; uint32_t *tri = malloc(4 * (m->max_face_triangles * 3 + 3)); for (size_t f = 0; f < m->num_faces; f++) T += m->faces.data[f].num_indices >= 3 ? m->faces.data[f].num_indices - 2 : 0;
      float *P = malloc(4 * 3 * m->num_vertices); for (size_t i = 0; i < m->num_vertices; i++) for (int c = 0; c < 3; c++) P[i * 3 + c] = (float)m->vertices.data[i].v[c];
      rec(NM("pos"), 'f', 2, (unsigned)m->num_vertices, 3, 0, 0, P);
      int *vi = malloc(4 * T * 3), *mt = malloc(4 * T); float *nr = malloc(4 * T * 9), *uv = malloc(4 * T * 6); size_t q = 0;
      for (size_t f = 0; f < m->num_faces; f++) { uint32_t nt = ufbx_triangulate_face(tri, m->max_face_triangles * 3, m, m->faces.data[f]); for (uint32_t t = 0; t < nt; t++) { mt[q] = m->face_material.count ? (int)m->face_material.data[f] : 0;
        for (int c = 0; c < 3; c++) { uint32_t ix = tri[t * 3 + c]; vi[q * 3 + c] = (int)m->vertex_indices.data[ix]; ufbx_vec3 n = ufbx_get_vertex_vec3(&m->vertex_normal, ix); nr[(q * 3 + c) * 3] = n.x; nr[(q * 3 + c) * 3 + 1] = n.y; nr[(q * 3 + c) * 3 + 2] = n.z;
          ufbx_vec2 u = { 0 }; if (m->vertex_uv.exists) u = ufbx_get_vertex_vec2(&m->vertex_uv, ix); uv[(q * 3 + c) * 2] = u.x; uv[(q * 3 + c) * 2 + 1] = u.y; } q++; } }
      rec(NM("tri_v"), 'i', 2, (unsigned)q, 3, 0, 0, vi); rec(NM("tri_mat"), 'i', 1, (unsigned)q, 0, 0, 0, mt); rec(NM("tri_n"), 'f', 3, (unsigned)q, 3, 3, 0, nr); rec(NM("tri_uv"), 'f', 3, (unsigned)q, 3, 2, 0, uv);
      { size_t L = 0; for (size_t i = 0; i < m->materials.count; i++) L += m->materials.data[i]->name.length + 1; char *b = malloc(L + 1), *p = b; for (size_t i = 0; i < m->materials.count; i++) { memcpy(p, m->materials.data[i]->name.data, m->materials.data[i]->name.length); p += m->materials.data[i]->name.length; *p++ = '\n'; } rec(NM("materials"), 'B', 1, (unsigned)L, 0, 0, 0, b);
        L = 0; char tx[8192]; tx[0] = 0; for (size_t i = 0; i < m->materials.count; i++) for (size_t t = 0; t < m->materials.data[i]->textures.count; t++) { char l[512]; snprintf(l, 512, "%zu|%s|%s\n", i, m->materials.data[i]->textures.data[t].material_prop.data, m->materials.data[i]->textures.data[t].texture->filename.data); strncat(tx, l, sizeof tx - strlen(tx) - 1); } rec(NM("textures"), 'B', 1, (unsigned)strlen(tx), 0, 0, 0, tx); }
      if (m->skin_deformers.count) { ufbx_skin_deformer *sk = m->skin_deformers.data[0]; size_t C = sk->clusters.count, W = 0; int *cn = malloc(4 * C); float *g2b = malloc(48 * C), *bpw = malloc(48 * C);
        for (size_t c = 0; c < C; c++) { cn[c] = sk->clusters.data[c]->bone_node ? (int)sk->clusters.data[c]->bone_node->typed_id : -1; put_m(g2b + c * 12, sk->clusters.data[c]->geometry_to_bone); put_m(bpw + c * 12, sk->clusters.data[c]->bind_to_world); W += sk->clusters.data[c]->num_weights; }
        rec(NM("clu_node"), 'i', 1, (unsigned)C, 0, 0, 0, cn); rec(NM("clu_g2b"), 'f', 2, (unsigned)C, 12, 0, 0, g2b); rec(NM("clu_bind"), 'f', 2, (unsigned)C, 12, 0, 0, bpw);
        int *wv = malloc(4 * W), *wc = malloc(4 * W); float *ww = malloc(4 * W); size_t w = 0; for (size_t c = 0; c < C; c++) { ufbx_skin_cluster *cl = sk->clusters.data[c]; for (size_t i = 0; i < cl->num_weights; i++) { wv[w] = (int)cl->vertices.data[i]; wc[w] = (int)c; ww[w++] = (float)cl->weights.data[i]; } }
        rec(NM("w_vert"), 'i', 1, (unsigned)W, 0, 0, 0, wv); rec(NM("w_clu"), 'i', 1, (unsigned)W, 0, 0, 0, wc); rec(NM("w_val"), 'f', 1, (unsigned)W, 0, 0, 0, ww); }
      if (m->blend_deformers.count) { ufbx_blend_deformer *bd = m->blend_deformers.data[0]; size_t B = 0, L = 0; for (size_t c = 0; c < bd->channels.count; c++) if (bd->channels.data[c]->target_shape) { B++; L += bd->channels.data[c]->name.length + 1; }
        char *b = malloc(L + 1), *p = b; float *D = calloc(B * m->num_vertices * 3, 4); size_t bi = 0; for (size_t c = 0; c < bd->channels.count; c++) { ufbx_blend_shape *sh = bd->channels.data[c]->target_shape; if (!sh) continue; memcpy(p, bd->channels.data[c]->name.data, bd->channels.data[c]->name.length); p += bd->channels.data[c]->name.length; *p++ = '\n';
          for (size_t i = 0; i < sh->num_offsets; i++) { uint32_t v = sh->offset_vertices.data[i]; for (int a = 0; a < 3; a++) D[(bi * m->num_vertices + v) * 3 + a] = (float)sh->position_offsets.data[i].v[a]; } bi++; }
        rec(NM("bs_names"), 'B', 1, (unsigned)L, 0, 0, 0, b); rec(NM("bs"), 'f', 3, (unsigned)B, (unsigned)m->num_vertices, 3, 0, D); }
      mi++; }
  }
  fclose(F); ufbx_free_scene(s); return 0;
}
