#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <wayland-client.h>

#include "viewporter-client-protocol.h"
#include "wlr-layer-shell-unstable-v1-client-protocol.h"
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
#include "cursor-shape-v1-client-protocol.h"
#endif

#define POKOPUFF_MAX_RECTS 64
#define POKOPUFF_MAX_OUTPUTS 16
#define POKOPUFF_IN_BUF_INIT 16384
#define POKOPUFF_IN_BUF_MAX (256 * 1024)
#ifndef BTN_LEFT
#define BTN_LEFT 0x110
#define BTN_RIGHT 0x111
#define BTN_MIDDLE 0x112
#endif

struct pokopuff_state;

struct pokopuff_buf_tag {
    struct pokopuff_state *state;
    int slot;
};

struct pokopuff_output_entry {
    struct wl_output *output;
    uint32_t global_name;
    int32_t x;
    int32_t y;
    bool has_geom;
    char name[64];
};

struct pokopuff_state {
    struct wl_display *display;
    struct wl_registry *registry;
    struct wl_compositor *compositor;
    struct wl_shm *shm;
    struct zwlr_layer_shell_v1 *layer_shell;
    struct wp_viewporter *viewporter;
    struct wp_viewport *viewport;
    struct wl_surface *surface;
    struct wl_region *empty_region;
    struct wl_region *input_region;
    struct zwlr_layer_surface_v1 *layer_surface;

    struct pokopuff_output_entry outputs[POKOPUFF_MAX_OUTPUTS];
    int output_count;
    const char *want_output_name;
    bool want_output_pos;
    int want_output_x;
    int want_output_y;

    struct wl_seat *seat;
    struct wl_pointer *pointer;
    uint32_t pointer_enter_serial;
    bool pointer_inside;
    int buttons_down;
    bool input_grab_active;
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
    struct wp_cursor_shape_manager_v1 *cursor_shape_manager;
    struct wp_cursor_shape_device_v1 *cursor_shape_device;
#endif

    int shm_fd;
    void *shm_map;
    size_t shm_size;
    size_t frame_bytes;
    bool has_staging;
    struct wl_shm_pool *shm_pool;
    struct wl_buffer *buffers[2];
    bool buf_busy[2];
    struct pokopuff_buf_tag buf_tags[2];
    int buf_w;
    int buf_h;
    int buf_stride;

    uint32_t configured_w;
    uint32_t configured_h;
    bool configured;
    bool mapped;
    bool running;
    struct wl_callback *frame_cb;
};

static volatile sig_atomic_t g_stop = 0;

static void handle_sig(int sig) {
    (void)sig;
    g_stop = 1;
}

static void destroy_shm_buffers(struct pokopuff_state *s) {
    for (int i = 0; i < 2; i++) {
        if (s->buffers[i]) {
            wl_buffer_destroy(s->buffers[i]);
            s->buffers[i] = NULL;
        }
        s->buf_busy[i] = false;
    }
    if (s->shm_pool) {
        wl_shm_pool_destroy(s->shm_pool);
        s->shm_pool = NULL;
    }
    if (s->shm_map && s->shm_map != MAP_FAILED) {
        munmap(s->shm_map, s->shm_size);
        s->shm_map = NULL;
    }
    if (s->shm_fd >= 0) {
        close(s->shm_fd);
        s->shm_fd = -1;
    }
    s->shm_size = 0;
    s->frame_bytes = 0;
    s->has_staging = false;
    s->buf_w = 0;
    s->buf_h = 0;
    s->buf_stride = 0;
}

static void apply_input_region(struct pokopuff_state *s) {
    if (!s->surface) return;
    if (s->input_grab_active) {
        /* Expand input region to full surface during an active drag so fast pointer motion never drops it. */
        wl_surface_set_input_region(s->surface, NULL);
    } else if (s->input_region) {
        wl_surface_set_input_region(s->surface, s->input_region);
    } else if (s->empty_region) {
        wl_surface_set_input_region(s->surface, s->empty_region);
    }
}

/* rects format: "x,y,w,h;x,y,w,h" in surface-local logical pixels. Empty string = no input. */
static void set_input_rects(struct pokopuff_state *s, const char *rects) {
    if (!s->compositor || !s->surface) return;
    if (s->input_region) {
        wl_region_destroy(s->input_region);
        s->input_region = NULL;
    }

    int count = 0;
    const char *p = rects;
    while (p && *p && count < POKOPUFF_MAX_RECTS) {
        int x = 0, y = 0, w = 0, h = 0;
        if (sscanf(p, "%d,%d,%d,%d", &x, &y, &w, &h) == 4 && w > 0 && h > 0) {
            if (!s->input_region) {
                s->input_region = wl_compositor_create_region(s->compositor);
            }
            wl_region_add(s->input_region, x, y, w, h);
            count++;
        }
        const char *semi = strchr(p, ';');
        if (!semi) break;
        p = semi + 1;
    }

    if (!s->input_grab_active) {
        apply_input_region(s);
        if (s->mapped) {
            wl_surface_commit(s->surface);
            wl_display_flush(s->display);
        }
    }
}

static void set_cursor_shape(struct pokopuff_state *s) {
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
    if (!s->cursor_shape_device || !s->pointer_inside) return;
    wp_cursor_shape_device_v1_set_shape(
        s->cursor_shape_device,
        s->pointer_enter_serial,
        s->buttons_down > 0 ? WP_CURSOR_SHAPE_DEVICE_V1_SHAPE_GRABBING
                            : WP_CURSOR_SHAPE_DEVICE_V1_SHAPE_GRAB);
#else
    (void)s;
#endif
}

static void emit_pointer(const char *ev, wl_fixed_t x, wl_fixed_t y) {
    printf("{\"type\":\"pointer\",\"ev\":\"%s\",\"x\":%.2f,\"y\":%.2f}\n",
           ev, wl_fixed_to_double(x), wl_fixed_to_double(y));
    fflush(stdout);
}

static wl_fixed_t g_last_x = 0;
static wl_fixed_t g_last_y = 0;

static void pointer_enter(void *data, struct wl_pointer *ptr, uint32_t serial,
                          struct wl_surface *surface, wl_fixed_t x, wl_fixed_t y) {
    (void)ptr;
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    if (surface != s->surface) return;
    s->pointer_enter_serial = serial;
    s->pointer_inside = true;
    g_last_x = x;
    g_last_y = y;
    set_cursor_shape(s);
    emit_pointer("enter", x, y);
}

static void pointer_leave(void *data, struct wl_pointer *ptr, uint32_t serial,
                          struct wl_surface *surface) {
    (void)ptr;
    (void)serial;
    (void)surface;
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    s->pointer_inside = false;
    bool had_grab = s->input_grab_active;
    s->input_grab_active = false;
    if (s->buttons_down > 0) {
        s->buttons_down = 0;
        printf("{\"type\":\"pointer\",\"ev\":\"up\",\"button\":\"left\",\"x\":%.2f,\"y\":%.2f}\n",
               wl_fixed_to_double(g_last_x), wl_fixed_to_double(g_last_y));
    }
    if (had_grab && s->surface && s->mapped) {
        apply_input_region(s);
        wl_surface_commit(s->surface);
        wl_display_flush(s->display);
    }
    emit_pointer("leave", g_last_x, g_last_y);
}

static void pointer_motion(void *data, struct wl_pointer *ptr, uint32_t time,
                           wl_fixed_t x, wl_fixed_t y) {
    (void)data;
    (void)ptr;
    (void)time;
    g_last_x = x;
    g_last_y = y;
    emit_pointer("move", x, y);
}

static void pointer_button(void *data, struct wl_pointer *ptr, uint32_t serial,
                           uint32_t time, uint32_t button, uint32_t state) {
    (void)ptr;
    (void)serial;
    (void)time;
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    const char *name = button == BTN_RIGHT ? "right" : button == BTN_MIDDLE ? "middle" : "left";
    bool pressed = state == WL_POINTER_BUTTON_STATE_PRESSED;
    bool prev_grab = s->input_grab_active;

    if (pressed) {
        int prev_buttons = s->buttons_down;
        s->buttons_down++;
        if (button == BTN_LEFT && prev_buttons == 0) {
            s->input_grab_active = true;
        }
    } else if (s->buttons_down > 0) {
        s->buttons_down--;
        if (s->buttons_down == 0) {
            s->input_grab_active = false;
        }
    }

    if (s->input_grab_active != prev_grab && s->surface && s->mapped) {
        apply_input_region(s);
        wl_surface_commit(s->surface);
        wl_display_flush(s->display);
    }

    set_cursor_shape(s);
    printf("{\"type\":\"pointer\",\"ev\":\"%s\",\"button\":\"%s\",\"x\":%.2f,\"y\":%.2f}\n",
           pressed ? "down" : "up", name, wl_fixed_to_double(g_last_x), wl_fixed_to_double(g_last_y));
    fflush(stdout);
}

static void pointer_axis(void *data, struct wl_pointer *ptr, uint32_t time,
                         uint32_t axis, wl_fixed_t value) {
    (void)data; (void)ptr; (void)time; (void)axis; (void)value;
}
static void pointer_frame(void *data, struct wl_pointer *ptr) {
    (void)data; (void)ptr;
}
static void pointer_axis_source(void *data, struct wl_pointer *ptr, uint32_t src) {
    (void)data; (void)ptr; (void)src;
}
static void pointer_axis_stop(void *data, struct wl_pointer *ptr, uint32_t time, uint32_t axis) {
    (void)data; (void)ptr; (void)time; (void)axis;
}
static void pointer_axis_discrete(void *data, struct wl_pointer *ptr, uint32_t axis, int32_t d) {
    (void)data; (void)ptr; (void)axis; (void)d;
}

static const struct wl_pointer_listener pointer_listener = {
    .enter = pointer_enter,
    .leave = pointer_leave,
    .motion = pointer_motion,
    .button = pointer_button,
    .axis = pointer_axis,
    .frame = pointer_frame,
    .axis_source = pointer_axis_source,
    .axis_stop = pointer_axis_stop,
    .axis_discrete = pointer_axis_discrete,
};

static void seat_capabilities(void *data, struct wl_seat *seat, uint32_t caps) {
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    bool has_pointer = (caps & WL_SEAT_CAPABILITY_POINTER) != 0;
    if (has_pointer && !s->pointer) {
        s->pointer = wl_seat_get_pointer(seat);
        wl_pointer_add_listener(s->pointer, &pointer_listener, s);
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
        if (s->cursor_shape_manager) {
            s->cursor_shape_device =
                wp_cursor_shape_manager_v1_get_pointer(s->cursor_shape_manager, s->pointer);
        }
#endif
    } else if (!has_pointer && s->pointer) {
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
        if (s->cursor_shape_device) {
            wp_cursor_shape_device_v1_destroy(s->cursor_shape_device);
            s->cursor_shape_device = NULL;
        }
#endif
        wl_pointer_destroy(s->pointer);
        s->pointer = NULL;
    }
}

static void seat_name(void *data, struct wl_seat *seat, const char *name) {
    (void)data; (void)seat; (void)name;
}

static const struct wl_seat_listener seat_listener = {
    .capabilities = seat_capabilities,
    .name = seat_name,
};

static void output_geometry(void *data, struct wl_output *wl_output,
                            int32_t x, int32_t y,
                            int32_t physical_width, int32_t physical_height,
                            int32_t subpixel,
                            const char *make, const char *model,
                            int32_t transform) {
    (void)wl_output; (void)physical_width; (void)physical_height;
    (void)subpixel; (void)make; (void)model; (void)transform;
    struct pokopuff_output_entry *entry = (struct pokopuff_output_entry *)data;
    entry->x = x;
    entry->y = y;
    entry->has_geom = true;
}

static void output_mode(void *data, struct wl_output *wl_output,
                        uint32_t flags, int32_t width, int32_t height, int32_t refresh) {
    (void)data; (void)wl_output; (void)flags; (void)width; (void)height; (void)refresh;
}

static void output_done(void *data, struct wl_output *wl_output) {
    (void)data; (void)wl_output;
}

static void output_scale(void *data, struct wl_output *wl_output, int32_t factor) {
    (void)data; (void)wl_output; (void)factor;
}

static void output_name(void *data, struct wl_output *wl_output, const char *name) {
    (void)wl_output;
    struct pokopuff_output_entry *entry = (struct pokopuff_output_entry *)data;
    if (name) {
        strncpy(entry->name, name, sizeof(entry->name) - 1);
        entry->name[sizeof(entry->name) - 1] = '\0';
    }
}

static void output_description(void *data, struct wl_output *wl_output, const char *desc) {
    (void)data; (void)wl_output; (void)desc;
}

static const struct wl_output_listener output_listener = {
    .geometry = output_geometry,
    .mode = output_mode,
    .done = output_done,
    .scale = output_scale,
    .name = output_name,
    .description = output_description,
};

static struct wl_output *select_target_output(struct pokopuff_state *s) {
    if (s->want_output_name && s->want_output_name[0] != '\0') {
        for (int i = 0; i < s->output_count; i++) {
            if (s->outputs[i].name[0] != '\0' &&
                strcmp(s->outputs[i].name, s->want_output_name) == 0) {
                return s->outputs[i].output;
            }
        }
    }
    if (s->want_output_pos) {
        for (int i = 0; i < s->output_count; i++) {
            if (s->outputs[i].has_geom &&
                s->outputs[i].x == s->want_output_x &&
                s->outputs[i].y == s->want_output_y) {
                return s->outputs[i].output;
            }
        }
    }
    return NULL;
}

static void buffer_release(void *data, struct wl_buffer *buffer) {
    (void)buffer;
    struct pokopuff_buf_tag *tag = (struct pokopuff_buf_tag *)data;
    if (!tag || !tag->state) return;
    tag->state->buf_busy[tag->slot] = false;
    printf("{\"type\":\"release\",\"slot\":%d}\n", tag->slot);
    fflush(stdout);
}

static const struct wl_buffer_listener buffer_listener = {
    .release = buffer_release,
};

static bool init_shm_from_path(struct pokopuff_state *s, const char *path, int w, int h, int stride) {
    if (!path || w <= 0 || h <= 0 || stride < w * 4) return false;
    destroy_shm_buffers(s);

    size_t frame_bytes = (size_t)stride * (size_t)h;
    size_t pool_bytes = frame_bytes * 2;
    size_t staging_bytes = frame_bytes * 3;

    int fd = open(path, O_RDWR);
    if (fd < 0) {
        fprintf(stderr, "pokopuff-layer-overlay: failed to open shm file '%s': %s\n", path, strerror(errno));
        return false;
    }

    struct stat st;
    if (fstat(fd, &st) < 0 || (size_t)st.st_size < pool_bytes) {
        fprintf(stderr, "pokopuff-layer-overlay: shm file too small (%lld < %zu)\n",
                (long long)(st.st_size), pool_bytes);
        close(fd);
        return false;
    }

    size_t map_bytes = (size_t)st.st_size;
    void *mapped = mmap(NULL, map_bytes, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (mapped == MAP_FAILED) {
        fprintf(stderr, "pokopuff-layer-overlay: mmap failed: %s\n", strerror(errno));
        close(fd);
        return false;
    }

    struct wl_shm_pool *pool = wl_shm_create_pool(s->shm, fd, (int32_t)pool_bytes);
    if (!pool) {
        munmap(mapped, map_bytes);
        close(fd);
        return false;
    }

    struct wl_buffer *b0 = wl_shm_pool_create_buffer(pool, 0, w, h, stride, WL_SHM_FORMAT_ARGB8888);
    struct wl_buffer *b1 = wl_shm_pool_create_buffer(pool, (int32_t)frame_bytes, w, h, stride, WL_SHM_FORMAT_ARGB8888);
    if (!b0 || !b1) {
        if (b0) wl_buffer_destroy(b0);
        if (b1) wl_buffer_destroy(b1);
        wl_shm_pool_destroy(pool);
        munmap(mapped, map_bytes);
        close(fd);
        return false;
    }

    s->buf_tags[0].state = s;
    s->buf_tags[0].slot = 0;
    s->buf_tags[1].state = s;
    s->buf_tags[1].slot = 1;
    wl_buffer_add_listener(b0, &buffer_listener, &s->buf_tags[0]);
    wl_buffer_add_listener(b1, &buffer_listener, &s->buf_tags[1]);

    s->shm_fd = fd;
    s->shm_map = mapped;
    s->shm_size = map_bytes;
    s->frame_bytes = frame_bytes;
    s->has_staging = map_bytes >= staging_bytes;
    s->shm_pool = pool;
    s->buffers[0] = b0;
    s->buffers[1] = b1;
    s->buf_busy[0] = false;
    s->buf_busy[1] = false;
    s->buf_w = w;
    s->buf_h = h;
    s->buf_stride = stride;
    return true;
}

static void layer_surface_configure(void *data, struct zwlr_layer_surface_v1 *ls,
                                    uint32_t serial, uint32_t width, uint32_t height) {
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    zwlr_layer_surface_v1_ack_configure(ls, serial);
    bool changed = !s->configured || s->configured_w != width || s->configured_h != height;
    s->configured = true;
    s->configured_w = width;
    s->configured_h = height;

    if (s->viewport && width > 0 && height > 0) {
        wp_viewport_set_destination(s->viewport, (int32_t)width, (int32_t)height);
    }

    apply_input_region(s);
    if (s->mapped && changed) {
        wl_surface_commit(s->surface);
    }
    wl_display_flush(s->display);

    if (changed) {
        printf("{\"type\":\"configured\",\"width\":%u,\"height\":%u}\n", width, height);
        fflush(stdout);
    }
}

static void layer_surface_closed(void *data, struct zwlr_layer_surface_v1 *ls) {
    (void)ls;
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    printf("{\"type\":\"closed\"}\n");
    fflush(stdout);
    s->running = false;
}

static const struct zwlr_layer_surface_v1_listener layer_surface_listener = {
    .configure = layer_surface_configure,
    .closed = layer_surface_closed,
};

static void registry_global(void *data, struct wl_registry *reg,
                            uint32_t name, const char *iface, uint32_t version) {
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    if (strcmp(iface, wl_compositor_interface.name) == 0) {
        uint32_t v = version >= 4 ? 4 : version;
        s->compositor = wl_registry_bind(reg, name, &wl_compositor_interface, v);
    } else if (strcmp(iface, wl_shm_interface.name) == 0) {
        s->shm = wl_registry_bind(reg, name, &wl_shm_interface, 1);
    } else if (strcmp(iface, zwlr_layer_shell_v1_interface.name) == 0) {
        uint32_t v = version >= 4 ? 4 : version;
        s->layer_shell = wl_registry_bind(reg, name, &zwlr_layer_shell_v1_interface, v);
    } else if (strcmp(iface, wp_viewporter_interface.name) == 0) {
        s->viewporter = wl_registry_bind(reg, name, &wp_viewporter_interface, 1);
    } else if (strcmp(iface, wl_seat_interface.name) == 0 && !s->seat) {
        uint32_t v = version >= 5 ? 5 : version;
        s->seat = wl_registry_bind(reg, name, &wl_seat_interface, v);
        wl_seat_add_listener(s->seat, &seat_listener, s);
    } else if (strcmp(iface, wl_output_interface.name) == 0 && s->output_count < POKOPUFF_MAX_OUTPUTS) {
        uint32_t v = version >= 4 ? 4 : version;
        struct pokopuff_output_entry *entry = &s->outputs[s->output_count++];
        memset(entry, 0, sizeof(*entry));
        entry->global_name = name;
        entry->output = wl_registry_bind(reg, name, &wl_output_interface, v);
        wl_output_add_listener(entry->output, &output_listener, entry);
    }
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
    else if (strcmp(iface, wp_cursor_shape_manager_v1_interface.name) == 0) {
        s->cursor_shape_manager = wl_registry_bind(reg, name, &wp_cursor_shape_manager_v1_interface, 1);
    }
#endif
}

static void registry_global_remove(void *data, struct wl_registry *reg, uint32_t name) {
    (void)data;
    (void)reg;
    (void)name;
}

static const struct wl_registry_listener registry_listener = {
    .global = registry_global,
    .global_remove = registry_global_remove,
};

static void frame_done(void *data, struct wl_callback *cb, uint32_t time) {
    (void)time;
    struct pokopuff_state *s = (struct pokopuff_state *)data;
    if (s->frame_cb == cb) s->frame_cb = NULL;
    wl_callback_destroy(cb);
    printf("{\"type\":\"done\"}\n");
    fflush(stdout);
}

static const struct wl_callback_listener frame_listener = {
    .done = frame_done,
};

static bool json_get_string(const char *line, const char *key, char *out, size_t out_cap) {
    char pat[64];
    snprintf(pat, sizeof(pat), "\"%s\":\"", key);
    const char *p = strstr(line, pat);
    if (!p) return false;
    p += strlen(pat);

    size_t i = 0;
    while (*p && *p != '"' && i + 1 < out_cap) {
        if (*p == '\\' && p[1]) {
            p++;
        }
        out[i++] = *p++;
    }
    out[i] = '\0';
    return true;
}

static bool json_get_int(const char *line, const char *key, int *out) {
    char pat[64];
    snprintf(pat, sizeof(pat), "\"%s\":", key);
    const char *p = strstr(line, pat);
    if (!p) return false;
    p += strlen(pat);
    while (*p == ' ' || *p == '\t') p++;
    char *end = NULL;
    long v = strtol(p, &end, 10);
    if (end == p) return false;
    *out = (int)v;
    return true;
}

static void commit_frame_slot(struct pokopuff_state *s, int slot, int dx, int dy, int dw, int dh) {
    s->buf_busy[slot] = true;
    wl_surface_attach(s->surface, s->buffers[slot], 0, 0);
    if (s->viewport && s->configured_w > 0 && s->configured_h > 0) {
        wp_viewport_set_destination(s->viewport, (int32_t)s->configured_w, (int32_t)s->configured_h);
    }
    apply_input_region(s);
    if (wl_surface_get_version(s->surface) >= 4) {
        wl_surface_damage_buffer(s->surface, dx, dy, dw, dh);
    } else {
        wl_surface_damage(s->surface, dx, dy, dw, dh);
    }
    if (s->frame_cb) wl_callback_destroy(s->frame_cb);
    s->frame_cb = wl_surface_frame(s->surface);
    wl_callback_add_listener(s->frame_cb, &frame_listener, s);
    s->mapped = true;
    wl_surface_commit(s->surface);
    wl_display_flush(s->display);
}

static void handle_command(struct pokopuff_state *s, const char *line) {
    char op[32];
    if (!json_get_string(line, "op", op, sizeof(op))) return;

    if (strcmp(op, "init") == 0) {
        char path[1024];
        int w = 0, h = 0, stride = 0;
        if (json_get_string(line, "path", path, sizeof(path)) &&
            json_get_int(line, "width", &w) &&
            json_get_int(line, "height", &h) &&
            json_get_int(line, "stride", &stride)) {
            init_shm_from_path(s, path, w, h, stride);
        }
    } else if (strcmp(op, "frame") == 0) {
        int slot = 0, dx = 0, dy = 0, dw = s->buf_w, dh = s->buf_h, staged = 0;
        if (!json_get_int(line, "slot", &slot)) slot = 0;
        if (slot < 0 || slot > 1 || !s->buffers[slot]) return;
        json_get_int(line, "dx", &dx);
        json_get_int(line, "dy", &dy);
        if (!json_get_int(line, "dw", &dw) || dw <= 0) dw = s->buf_w;
        if (!json_get_int(line, "dh", &dh) || dh <= 0) dh = s->buf_h;
        json_get_int(line, "staged", &staged);

        if (dx < 0) dx = 0;
        if (dy < 0) dy = 0;
        if (dx >= s->buf_w) dx = s->buf_w - 1;
        if (dy >= s->buf_h) dy = s->buf_h - 1;
        if (dx + dw > s->buf_w) dw = s->buf_w - dx;
        if (dy + dh > s->buf_h) dh = s->buf_h - dy;
        if (dw <= 0 || dh <= 0) return;

        if (staged == 1 && s->has_staging && s->shm_map) {
            const uint8_t *src = (const uint8_t *)s->shm_map + s->frame_bytes * 2;
            uint8_t *dst = (uint8_t *)s->shm_map + (size_t)slot * s->frame_bytes;
            size_t row_bytes = (size_t)dw * 4;
            if (dx == 0 && dw == s->buf_w) {
                memcpy(dst + (size_t)dy * (size_t)s->buf_stride, src, row_bytes * (size_t)dh);
            } else {
                for (int row = 0; row < dh; row++) {
                    memcpy(
                        dst + (size_t)(dy + row) * (size_t)s->buf_stride + (size_t)dx * 4,
                        src + (size_t)row * row_bytes,
                        row_bytes
                    );
                }
            }
        }

        commit_frame_slot(s, slot, dx, dy, dw, dh);
    } else if (strcmp(op, "frame_rects") == 0) {
        int slot = 0;
        if (!json_get_int(line, "slot", &slot)) slot = 0;
        if (slot < 0 || slot > 1 || !s->buffers[slot] || !s->has_staging || !s->shm_map) return;

        struct { int x, y, w, h; } damage[POKOPUFF_MAX_RECTS * 2];
        int damage_count = 0;
        const uint8_t *src_base = (const uint8_t *)s->shm_map + s->frame_bytes * 2;
        uint8_t *dst = (uint8_t *)s->shm_map + (size_t)slot * s->frame_bytes;

        char clear_rects[4096];
        if (json_get_string(line, "clear", clear_rects, sizeof(clear_rects)) && clear_rects[0] != '\0') {
            const char *cp = clear_rects;
            while (cp && *cp && damage_count < POKOPUFF_MAX_RECTS) {
                int cx = 0, cy = 0, cw = 0, ch = 0;
                if (sscanf(cp, "%d,%d,%d,%d", &cx, &cy, &cw, &ch) == 4) {
                    if (cx < 0) cx = 0;
                    if (cy < 0) cy = 0;
                    if (cx < s->buf_w && cy < s->buf_h) {
                        if (cx + cw > s->buf_w) cw = s->buf_w - cx;
                        if (cy + ch > s->buf_h) ch = s->buf_h - cy;
                        if (cw > 0 && ch > 0) {
                            size_t clear_row_bytes = (size_t)cw * 4;
                            if (cx == 0 && cw == s->buf_w) {
                                memset(dst + (size_t)cy * (size_t)s->buf_stride, 0, clear_row_bytes * (size_t)ch);
                            } else {
                                for (int row = 0; row < ch; row++) {
                                    memset(
                                        dst + (size_t)(cy + row) * (size_t)s->buf_stride + (size_t)cx * 4,
                                        0,
                                        clear_row_bytes
                                    );
                                }
                            }
                            damage[damage_count].x = cx;
                            damage[damage_count].y = cy;
                            damage[damage_count].w = cw;
                            damage[damage_count].h = ch;
                            damage_count++;
                        }
                    }
                }
                const char *semi = strchr(cp, ';');
                if (!semi) break;
                cp = semi + 1;
            }
        }

        char rects[4096];
        size_t src_offset = 0;
        if (json_get_string(line, "rects", rects, sizeof(rects)) && rects[0] != '\0') {
            int blit_count = 0;
            const char *p = rects;
            while (p && *p && blit_count < POKOPUFF_MAX_RECTS && damage_count < POKOPUFF_MAX_RECTS * 2) {
                int dx = 0, dy = 0, dw = 0, dh = 0;
                if (sscanf(p, "%d,%d,%d,%d", &dx, &dy, &dw, &dh) == 4) {
                    if (dx < 0) dx = 0;
                    if (dy < 0) dy = 0;
                    if (dx < s->buf_w && dy < s->buf_h) {
                        if (dx + dw > s->buf_w) dw = s->buf_w - dx;
                        if (dy + dh > s->buf_h) dh = s->buf_h - dy;
                        if (dw > 0 && dh > 0) {
                            size_t row_bytes = (size_t)dw * 4;
                            size_t rect_bytes = row_bytes * (size_t)dh;
                            if (src_offset + rect_bytes > s->frame_bytes) break;
                            const uint8_t *src = src_base + src_offset;
                            if (dx == 0 && dw == s->buf_w) {
                                memcpy(dst + (size_t)dy * (size_t)s->buf_stride, src, rect_bytes);
                            } else {
                                for (int row = 0; row < dh; row++) {
                                    memcpy(
                                        dst + (size_t)(dy + row) * (size_t)s->buf_stride + (size_t)dx * 4,
                                        src + (size_t)row * row_bytes,
                                        row_bytes
                                    );
                                }
                            }
                            src_offset += rect_bytes;
                            damage[damage_count].x = dx;
                            damage[damage_count].y = dy;
                            damage[damage_count].w = dw;
                            damage[damage_count].h = dh;
                            damage_count++;
                            blit_count++;
                        }
                    }
                }
                const char *semi = strchr(p, ';');
                if (!semi) break;
                p = semi + 1;
            }
        }

        if (damage_count > 0) {
            s->buf_busy[slot] = true;
            wl_surface_attach(s->surface, s->buffers[slot], 0, 0);
            if (s->viewport && s->configured_w > 0 && s->configured_h > 0) {
                wp_viewport_set_destination(s->viewport, (int32_t)s->configured_w, (int32_t)s->configured_h);
            }
            apply_input_region(s);
            bool use_damage_buffer = wl_surface_get_version(s->surface) >= 4;
            for (int i = 0; i < damage_count; i++) {
                if (use_damage_buffer) {
                    wl_surface_damage_buffer(s->surface, damage[i].x, damage[i].y, damage[i].w, damage[i].h);
                } else {
                    wl_surface_damage(s->surface, damage[i].x, damage[i].y, damage[i].w, damage[i].h);
                }
            }
            if (s->frame_cb) wl_callback_destroy(s->frame_cb);
            s->frame_cb = wl_surface_frame(s->surface);
            wl_callback_add_listener(s->frame_cb, &frame_listener, s);
            s->mapped = true;
            wl_surface_commit(s->surface);
            wl_display_flush(s->display);
        }
    } else if (strcmp(op, "zero") == 0) {
        int slot = 0;
        if (!json_get_int(line, "slot", &slot)) slot = 0;
        if (slot < 0 || slot > 1 || !s->buffers[slot] || !s->shm_map) return;
        memset(s->shm_map, 0, s->frame_bytes * 2);
        commit_frame_slot(s, slot, 0, 0, s->buf_w, s->buf_h);
    } else if (strcmp(op, "clear") == 0) {
        wl_surface_attach(s->surface, NULL, 0, 0);
        apply_input_region(s);
        s->mapped = false;
        wl_surface_commit(s->surface);
        wl_display_flush(s->display);
    } else if (strcmp(op, "input") == 0) {
        char rects[6144];
        if (!json_get_string(line, "rects", rects, sizeof(rects))) rects[0] = '\0';
        set_input_rects(s, rects);
    } else if (strcmp(op, "quit") == 0) {
        s->running = false;
    }
}

int main(int argc, char **argv) {
    prctl(PR_SET_PDEATHSIG, SIGTERM);
    signal(SIGTERM, handle_sig);
    signal(SIGINT, handle_sig);
    signal(SIGPIPE, SIG_IGN);

    struct pokopuff_state s;
    memset(&s, 0, sizeof(s));
    s.shm_fd = -1;
    s.running = true;

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--output-name") == 0 && i + 1 < argc) {
            s.want_output_name = argv[++i];
        } else if (strcmp(argv[i], "--output-x") == 0 && i + 1 < argc) {
            s.want_output_x = atoi(argv[++i]);
            s.want_output_pos = true;
        } else if (strcmp(argv[i], "--output-y") == 0 && i + 1 < argc) {
            s.want_output_y = atoi(argv[++i]);
            s.want_output_pos = true;
        }
    }

    s.display = wl_display_connect(NULL);
    if (!s.display) {
        fprintf(stderr, "pokopuff-layer-overlay: cannot connect to Wayland display\n");
        return 1;
    }

    s.registry = wl_display_get_registry(s.display);
    wl_registry_add_listener(s.registry, &registry_listener, &s);
    wl_display_roundtrip(s.display);
    /* Second roundtrip delivers wl_seat capabilities and wl_output geometry/names. */
    wl_display_roundtrip(s.display);

    if (!s.layer_shell) {
        printf("{\"type\":\"unsupported\"}\n");
        fflush(stdout);
        for (int i = 0; i < s.output_count; i++) {
            if (s.outputs[i].output) wl_output_destroy(s.outputs[i].output);
        }
        if (s.viewporter) wp_viewporter_destroy(s.viewporter);
        if (s.shm) wl_shm_destroy(s.shm);
        if (s.compositor) wl_compositor_destroy(s.compositor);
        if (s.registry) wl_registry_destroy(s.registry);
        wl_display_disconnect(s.display);
        return 2;
    }

    if (!s.compositor || !s.shm) {
        fprintf(stderr, "pokopuff-layer-overlay: missing wl_compositor or wl_shm\n");
        return 1;
    }

    s.surface = wl_compositor_create_surface(s.compositor);
    s.empty_region = wl_compositor_create_region(s.compositor);
    apply_input_region(&s);

    if (s.viewporter) {
        s.viewport = wp_viewporter_get_viewport(s.viewporter, s.surface);
    }

    struct wl_output *target_output = select_target_output(&s);

    s.layer_surface = zwlr_layer_shell_v1_get_layer_surface(
        s.layer_shell,
        s.surface,
        target_output,
        ZWLR_LAYER_SHELL_V1_LAYER_OVERLAY,
        "pokopuff-overlay"
    );

    zwlr_layer_surface_v1_set_anchor(
        s.layer_surface,
        ZWLR_LAYER_SURFACE_V1_ANCHOR_TOP |
            ZWLR_LAYER_SURFACE_V1_ANCHOR_BOTTOM |
            ZWLR_LAYER_SURFACE_V1_ANCHOR_LEFT |
            ZWLR_LAYER_SURFACE_V1_ANCHOR_RIGHT
    );
    zwlr_layer_surface_v1_set_size(s.layer_surface, 0, 0);
    zwlr_layer_surface_v1_set_exclusive_zone(s.layer_surface, -1);
    zwlr_layer_surface_v1_set_keyboard_interactivity(
        s.layer_surface,
        ZWLR_LAYER_SURFACE_V1_KEYBOARD_INTERACTIVITY_NONE
    );
    zwlr_layer_surface_v1_add_listener(s.layer_surface, &layer_surface_listener, &s);

    apply_input_region(&s);
    wl_surface_commit(s.surface);
    wl_display_flush(s.display);

    int wl_fd = wl_display_get_fd(s.display);
    size_t in_cap = POKOPUFF_IN_BUF_INIT;
    char *in_buf = (char *)malloc(in_cap);
    if (!in_buf) {
        return 1;
    }
    size_t in_len = 0;
    bool discarding_line = false;

    while (s.running && !g_stop) {
        while (wl_display_prepare_read(s.display) != 0) {
            wl_display_dispatch_pending(s.display);
        }
        wl_display_flush(s.display);

        struct pollfd fds[2];
        fds[0].fd = wl_fd;
        fds[0].events = POLLIN;
        fds[1].fd = STDIN_FILENO;
        fds[1].events = POLLIN;

        int ret = poll(fds, 2, -1);
        if (ret < 0) {
            wl_display_cancel_read(s.display);
            if (errno == EINTR) continue;
            break;
        }

        if (fds[0].revents & POLLIN) {
            if (wl_display_read_events(s.display) < 0) {
                break;
            }
            wl_display_dispatch_pending(s.display);
        } else {
            wl_display_cancel_read(s.display);
            if (fds[0].revents & (POLLERR | POLLHUP)) {
                break;
            }
        }

        if (fds[1].revents & POLLIN) {
            if (in_len + 1 >= in_cap) {
                if (in_cap < POKOPUFF_IN_BUF_MAX) {
                    size_t next_cap = in_cap * 2;
                    if (next_cap > POKOPUFF_IN_BUF_MAX) next_cap = POKOPUFF_IN_BUF_MAX;
                    char *grown = (char *)realloc(in_buf, next_cap);
                    if (grown) {
                        in_buf = grown;
                        in_cap = next_cap;
                    } else {
                        in_len = 0;
                        discarding_line = true;
                    }
                } else {
                    in_len = 0;
                    discarding_line = true;
                }
            }

            size_t avail = in_cap - in_len - 1;
            ssize_t n = read(STDIN_FILENO, in_buf + in_len, avail);
            if (n <= 0) {
                if (n < 0 && errno == EINTR) continue;
                break;
            }
            in_len += (size_t)n;
            in_buf[in_len] = '\0';

            char *line = in_buf;
            char *nl = NULL;
            while ((nl = strchr(line, '\n')) != NULL) {
                *nl = '\0';
                if (discarding_line) {
                    discarding_line = false;
                } else if (line[0] != '\0') {
                    handle_command(&s, line);
                }
                line = nl + 1;
            }
            size_t rem = strlen(line);
            if (discarding_line) {
                in_len = 0;
            } else {
                memmove(in_buf, line, rem);
                in_len = rem;
            }
        } else if (fds[1].revents & (POLLERR | POLLHUP)) {
            break;
        }
    }

    free(in_buf);
    destroy_shm_buffers(&s);
    if (s.layer_surface) zwlr_layer_surface_v1_destroy(s.layer_surface);
    if (s.viewport) wp_viewport_destroy(s.viewport);
    if (s.empty_region) wl_region_destroy(s.empty_region);
    if (s.input_region) wl_region_destroy(s.input_region);
#ifdef POKOPUFF_HAVE_CURSOR_SHAPE
    if (s.cursor_shape_device) wp_cursor_shape_device_v1_destroy(s.cursor_shape_device);
    if (s.cursor_shape_manager) wp_cursor_shape_manager_v1_destroy(s.cursor_shape_manager);
#endif
    if (s.pointer) wl_pointer_destroy(s.pointer);
    if (s.seat) wl_seat_destroy(s.seat);
    if (s.surface) wl_surface_destroy(s.surface);
    for (int i = 0; i < s.output_count; i++) {
        if (s.outputs[i].output) wl_output_destroy(s.outputs[i].output);
    }
    if (s.viewporter) wp_viewporter_destroy(s.viewporter);
    if (s.layer_shell) zwlr_layer_shell_v1_destroy(s.layer_shell);
    if (s.shm) wl_shm_destroy(s.shm);
    if (s.compositor) wl_compositor_destroy(s.compositor);
    if (s.registry) wl_registry_destroy(s.registry);
    wl_display_disconnect(s.display);
    return 0;
}
