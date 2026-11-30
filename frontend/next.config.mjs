const dev=process.env.NODE_ENV==='development';
export default {
  output: dev ? undefined : 'export',
  experimental:{cpus:1},
  trailingSlash:true,
  images:{unoptimized:true},
  ...(dev?{async rewrites(){return [{source:'/api/:path*',destination:'http://127.0.0.1:8000/api/:path*'},{source:'/score',destination:'http://127.0.0.1:8000/score'}]}}:{})
};

