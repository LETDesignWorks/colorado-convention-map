const paths={
map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 14h2m4 0h2m-8 3h2',
print:'M6 8V3h12v5M6 17H3v-7l2-2h14l2 2v7h-3M6 14h12v7H6zM17 11h1',
download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
tram:'M5 15V6q0-4 7-4t7 4v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M12 5v6M9 18l-3 4m9-4 3 4M9 15h.1m5.8 0h.1',
users:'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM17 4a4 4 0 0 1 0 7.5m1 4q4 1 4 5',
filter:'M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6',info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.3',
down:'M6 9l6 6 6-6',chevron:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6 6 18',
plus:'M5 12h14M12 5v14',minus:'M5 12h14',expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
fit:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v4m0 14v4M1 12h4m14 0h4M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
check:'M4 12l5 5L20 6',save:'M3 6a2 2 0 0 1 2-2h11l5 5v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM7 4v6h9V4M7 21v-7h10v7',
clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
edit:'M4 16 17 3l4 4-13 13-5 1ZM14 6l4 4'
}
export const icon=name=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
