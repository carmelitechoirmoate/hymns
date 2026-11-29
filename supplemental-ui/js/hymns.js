/* Hymn book behaviour: index filters, lyrics / sheet music switch, text size. */
;(function () {
  'use strict'
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k) } catch (e) { return null } },
    set: function (k, v) { try { window.localStorage.setItem(k, v) } catch (e) {} },
  }

  // Favourites: { slug: title }, stored on this device only
  var favs = {
    all: function () { try { return JSON.parse(store.get('hymn-favourites') || '{}') || {} } catch (e) { return {} } },
    toggle: function (slug, title) {
      var f = favs.all()
      if (f[slug]) delete f[slug]; else f[slug] = title
      store.set('hymn-favourites', JSON.stringify(f))
    },
  }

  function ready (fn) {
    if (document.readyState !== 'loading') fn()
    else document.addEventListener('DOMContentLoaded', fn)
  }

  // ---------- Offline: save the whole hymn book on this phone ----------
  // The service worker lives at the site root, next to index.html. Work out
  // where that is from this script's own address (<root>/_/js/hymns.js).
  if ('serviceWorker' in navigator) {
    var me = document.currentScript && document.currentScript.src
    var root = me && me.replace(/_\/js\/hymns\.js.*$/, '')
    if (root && /^https?:/.test(root)) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register(root + 'sw.js', { scope: root }).catch(function () {})
      })
    }
  }

  // ---------- Projector: big text, one verse at a time ----------
  function openProjector () {
    var verses = Array.prototype.slice.call(document.querySelectorAll('.doc .lyrics .paragraph'))
      .map(function (p) { return p.innerHTML })
    if (!verses.length) return
    var title = (document.querySelector('.doc h1.page') || {}).textContent || ''
    var i = 0
    var el = document.createElement('div')
    el.className = 'projector'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', 'Projector: ' + title)
    el.innerHTML = '<div class="projector-top"><span class="projector-title"></span>' +
      '<span class="projector-count"></span>' +
      '<button type="button" class="projector-close" aria-label="Close">&times;</button></div>' +
      '<div class="projector-verse" aria-live="polite"></div>' +
      '<div class="projector-nav"><button type="button" data-step="-1" aria-label="Previous verse">&lsaquo;</button>' +
      '<button type="button" data-step="1" aria-label="Next verse">&rsaquo;</button></div>'
    el.querySelector('.projector-title').textContent = title
    var verse = el.querySelector('.projector-verse')
    var count = el.querySelector('.projector-count')
    function show () {
      verse.innerHTML = '<div class="projector-text">' + verses[i] + '</div>'
      count.textContent = (i + 1) + ' / ' + verses.length
      // Shrink long verses until they fit the screen
      var text = verse.firstChild
      var size = 7
      text.style.fontSize = size + 'vmin'
      while (size > 2.5 && (text.scrollHeight > verse.clientHeight || text.scrollWidth > verse.clientWidth)) {
        size -= 0.25
        text.style.fontSize = size + 'vmin'
      }
    }
    function step (n) { i = Math.max(0, Math.min(verses.length - 1, i + n)); show() }
    function close () {
      document.removeEventListener('keydown', onKey)
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {})
      el.remove()
      document.documentElement.classList.remove('is-projecting')
    }
    function onKey (e) {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); step(1) }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); step(-1) }
    }
    el.querySelector('.projector-close').addEventListener('click', close)
    el.querySelectorAll('.projector-nav button').forEach(function (b) {
      b.addEventListener('click', function () { step(parseInt(b.dataset.step, 10)) })
    })
    // Tap the right half for the next verse, the left half for the previous one
    verse.addEventListener('click', function (e) { step(e.clientX > window.innerWidth / 2 ? 1 : -1) })
    var startX = null
    el.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX }, { passive: true })
    el.addEventListener('touchend', function (e) {
      if (startX === null) return
      var dx = e.changedTouches[0].clientX - startX
      if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1)
      startX = null
    })
    document.addEventListener('keydown', onKey)
    document.body.appendChild(el)
    document.documentElement.classList.add('is-projecting')
    if (el.requestFullscreen) el.requestFullscreen().catch(function () {})
    show()
    window.addEventListener('resize', function () { if (el.isConnected) show() })
  }

  ready(function () {
    var tools = document.querySelector('.hymn-tools')
    if (tools) {
      tools.innerHTML = (tools.dataset.sheet === 'true'
        ? '<div class="view-switch" role="group" aria-label="Show">' +
          '<button type="button" data-view="lyrics" aria-pressed="true">Lyrics</button>' +
          '<button type="button" data-view="sheet" aria-pressed="false">Sheet music</button></div>'
        : '') +
        '<div class="text-size" role="group" aria-label="Text size">' +
        '<button type="button" data-size="-1" aria-label="Smaller text">A\u2212</button>' +
        '<button type="button" data-size="1" aria-label="Larger text">A+</button></div>' +
        '<button type="button" class="project-button" aria-label="Show on a screen, one verse at a time">Project</button>' +
        '<button type="button" class="print-hymn-button" aria-label="Print the words in large text">Print</button>'
      tools.querySelector('.project-button').addEventListener('click', openProjector)
      tools.querySelector('.print-hymn-button').addEventListener('click', function () { window.print() })
      // Favourite star (kept on this phone only)
      var slug = (location.pathname.match(/([^/]+)\.html$/) || [])[1]
      var h1title = (document.querySelector('.doc h1.page') || {}).textContent || ''
      if (slug) {
        var star = document.createElement('button')
        star.type = 'button'
        star.className = 'fav-button'
        var paint = function () {
          var on = !!favs.all()[slug]
          star.textContent = on ? '★ Saved' : '☆ Save'
          star.setAttribute('aria-pressed', String(on))
          star.setAttribute('aria-label', on ? 'Remove from my favourites' : 'Add to my favourites')
        }
        star.addEventListener('click', function () { favs.toggle(slug, h1title.trim()); paint() })
        paint()
        tools.appendChild(star)
      }
      // Printed copies: the hymn's name at the top left of every page
      // (the page numbers at the bottom come from the print styles).
      var titleEl = document.querySelector('.doc h1.page')
      if (titleEl) {
        var css = '@page { @top-left { content: ' + JSON.stringify(titleEl.textContent.trim()) + '; } }'
        var st = document.createElement('style')
        st.media = 'print'
        st.textContent = css
        document.head.appendChild(st)
      }
      // Keep the hymn's name in view: it appears in the pinned bar once the
      // page title has scrolled off the top.
      var h1 = document.querySelector('.doc h1.page')
      if (h1) {
        var name = document.createElement('div')
        name.className = 'tools-title'
        name.textContent = h1.textContent
        name.setAttribute('aria-hidden', 'true')
        tools.insertBefore(name, tools.firstChild)
        if ('IntersectionObserver' in window) {
          new IntersectionObserver(function (entries) {
            tools.classList.toggle('show-title', !entries[0].isIntersecting)
          }, { rootMargin: '-56px 0px 0px 0px' }).observe(h1)
        }
      }
    }

    // Sunday pages: print the one-page hymn sheet
    var sheetTools = document.querySelector('.sheet-tools')
    if (sheetTools && document.querySelector('.hymn-sheet')) {
      sheetTools.innerHTML = '<button type="button" class="print-button">Print hymn sheet</button>' +
        (document.querySelector('.sheet-booklet') ? '<span class="sheet-hint">A booklet with the words of every song below.</span>' : '<span class="sheet-hint">One page with the words of every hymn below.</span>')
      sheetTools.querySelector('button').addEventListener('click', function () { window.print() })
      var sheetTitle = document.querySelector('.doc h1.page')
      if (sheetTitle) {
        var st2 = document.createElement('style')
        st2.media = 'print'
        st2.textContent = '@page { @top-left { content: ' + JSON.stringify(sheetTitle.textContent.trim()) + '; } }'
        document.head.appendChild(st2)
      }
    }
    // Text size for lyrics (remembered on this phone)
    var sizes = [1, 1.15, 1.3, 1.5, 1.75]
    var idx = parseInt(store.get('hymn-text-size') || '1', 10)
    if (!(idx >= 0 && idx < sizes.length)) idx = 1
    function applySize () { document.documentElement.style.setProperty('--lyrics-scale', sizes[idx]) }
    applySize()
    document.querySelectorAll('.text-size button').forEach(function (b) {
      b.addEventListener('click', function () {
        idx = Math.max(0, Math.min(sizes.length - 1, idx + parseInt(b.dataset.size, 10)))
        store.set('hymn-text-size', String(idx))
        applySize()
      })
    })

    // Lyrics / sheet music switch
    var buttons = document.querySelectorAll('.view-switch button')
    function show (view) {
      document.body.classList.toggle('show-sheet', view === 'sheet')
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === view)) })
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { show(b.dataset.view); store.set('hymn-view', b.dataset.view) })
    })
    if (buttons.length && store.get('hymn-view') === 'sheet') show('sheet')

    // What we'll sing: hide dates that have passed
    var days = document.querySelectorAll('.upcoming-day')
    if (days.length) {
      var t = new Date(); var today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0')
      var shown = 0
      days.forEach(function (d) { var past = d.dataset.date < today; d.hidden = past; if (!past) shown++ })
      var empty = document.querySelector('.upcoming-empty')
      if (empty) empty.hidden = shown > 0
    }

    // Home page: this phone's favourites
    var favBox = document.getElementById('my-favourites')
    if (favBox) {
      var f = favs.all()
      var slugs = Object.keys(f).sort(function (a, b) { return f[a].localeCompare(f[b]) })
      if (slugs.length) {
        var ul = document.createElement('ul')
        slugs.forEach(function (s) {
          var li = document.createElement('li')
          var a = document.createElement('a')
          a.href = 'hymns/' + s + '.html'
          a.textContent = f[s]
          li.appendChild(a)
          ul.appendChild(li)
        })
        var h = document.createElement('h2')
        h.textContent = '★ My favourites'
        favBox.appendChild(h)
        favBox.appendChild(ul)
        favBox.hidden = false
      }
    }

    // Hymn index filters
    var list = document.querySelector('.hymn-list')
    if (!list) return
    var favOnly = document.getElementById('hymn-filter-fav')
    var myFavs = favs.all()
    Array.prototype.forEach.call(list.children, function (li) {
      if (myFavs[li.dataset.slug]) li.classList.add('is-fav')
    })
    var text = document.getElementById('hymn-filter-text')
    var season = document.getElementById('hymn-filter-season')
    var part = document.getElementById('hymn-filter-part')
    var count = document.getElementById('hymn-filter-count')
    var items = Array.prototype.slice.call(list.children)
    function filter () {
      var words = text.value.toLowerCase().split(/\s+/).filter(Boolean)
      var s = season.value
      var p = part.value
      var shown = 0
      items.forEach(function (li) {
        var ok = words.every(function (w) { return li.dataset.text.indexOf(w) !== -1 }) &&
          (!s || li.dataset.season.split('|').indexOf(s) !== -1) &&
          (!p || li.dataset.part.split('|').indexOf(p) !== -1) &&
          (!favOnly || !favOnly.checked || li.classList.contains('is-fav'))
        li.hidden = !ok
        if (ok) shown++
      })
      count.textContent = shown
      var empty = document.getElementById('fav-empty')
      if (favOnly && favOnly.checked && !shown) {
        if (!empty) {
          empty = document.createElement('p')
          empty.id = 'fav-empty'
          empty.className = 'fav-empty'
          empty.textContent = 'No favourites yet. Open a hymn and tap ☆ Save to add it here.'
          list.parentNode.insertBefore(empty, list)
        }
        empty.hidden = false
      } else if (empty) empty.hidden = true
      store.set('hymn-fav-only', favOnly && favOnly.checked ? '1' : '')
    }
    if (favOnly) {
      favOnly.checked = store.get('hymn-fav-only') === '1'
      favOnly.addEventListener('change', filter)
      if (favOnly.checked) filter()
    }
    text.addEventListener('input', filter)
    season.addEventListener('change', filter)
    part.addEventListener('change', filter)
  })
})()
