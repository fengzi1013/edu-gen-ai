const { createApp } = Vue;

const API_BASE = window.location.origin + '/api';

createApp({
  data() {
    return {
      // 视图
      currentView: 'cases',
      showLogin: false,
      isRegister: false,

      // 用户
      user: null,
      token: localStorage.getItem('eduweb_token'),
      userApiKey: '',
      dailyUsage: null,
      dailyLimit: 10,

      // 案例
      cases: [],
      searchKeyword: '',
      previewCase: null,
      myCases: [],

      // 创建
      selectedPdf: null,
      generating: false,
      generatedHtml: '',
      newCaseTitle: '',

      // 反馈
      feedbackName: '',
      feedbackContent: '',
      feedbacks: [],

      // 表单
      loginForm: {
        username: '',
        password: '',
        email: ''
      }
    };
  },
  mounted() {
    this.checkAuth();
    this.loadCases();
  },
  methods: {
    // 认证
    async checkAuth() {
      if (!this.token) return;
      try {
        const res = await fetch(API_BASE + '/auth/me', {
          headers: { Authorization: 'Bearer ' + this.token }
        });
        if (res.ok) {
          this.user = await res.json();
          this.dailyUsage = this.user.daily_usage || 0;
        } else {
          this.logout();
        }
      } catch (e) {
        console.error('认证检查失败', e);
      }
    },

    async submitAuth() {
      const endpoint = this.isRegister ? '/auth/register' : '/auth/login';
      try {
        const res = await fetch(API_BASE + endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.loginForm)
        });
        const data = await res.json();
        if (res.ok) {
          if (this.isRegister) {
            alert('注册成功，请登录');
            this.isRegister = false;
          } else {
            this.token = data.token;
            this.user = data.user;
            localStorage.setItem('eduweb_token', this.token);
            this.showLogin = false;
            this.dailyUsage = 0;
          }
        } else {
          alert(data.error);
        }
      } catch (e) {
        alert('操作失败');
      }
    },

    logout() {
      this.token = null;
      this.user = null;
      localStorage.removeItem('eduweb_token');
      this.currentView = 'cases';
    },

    // 案例
    async loadCases() {
      try {
        const res = await fetch(API_BASE + '/cases');
        const data = await res.json();
        this.cases = data.cases;
      } catch (e) {
        console.error('加载案例失败', e);
      }
    },

    async searchCases() {
      try {
        const url = API_BASE + '/cases?search=' + encodeURIComponent(this.searchKeyword);
        const res = await fetch(url);
        const data = await res.json();
        this.cases = data.cases;
      } catch (e) {
        console.error('搜索失败', e);
      }
    },

    async viewCase(c) {
      this.previewCase = c;
      this.currentView = 'preview';
      this.loadFeedbacks(c.id);
    },

    async copyCase() {
      if (!this.token) return;
      try {
        const res = await fetch(API_BASE + '/cases/' + this.previewCase.id + '/copy', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + this.token }
        });
        const data = await res.json();
        if (res.ok) {
          alert('复制成功');
          this.loadCases();
        }
      } catch (e) {
        alert('复制失败');
      }
    },

    async deleteCase() {
      if (!confirm('确定删除这个案例？')) return;
      try {
        const res = await fetch(API_BASE + '/cases/' + this.previewCase.id, {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + this.token }
        });
        if (res.ok) {
          alert('删除成功');
          this.currentView = 'cases';
          this.loadCases();
        }
      } catch (e) {
        alert('删除失败');
      }
    },

    // 创建
    handlePdfUpload(e) {
      this.selectedPdf = e.target.files[0];
    },

    async generateFromPdf() {
      if (!this.selectedPdf) return;
      this.generating = true;

      const formData = new FormData();
      formData.append('pdf', this.selectedPdf);

      try {
        const res = await fetch(API_BASE + '/pdf/upload', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + this.token },
          body: formData
        });
        const data = await res.json();

        if (res.ok) {
          this.generatedHtml = data.html;
          this.newCaseTitle = data.caseId;
          // 更新剩余次数
          if (data.remaining !== undefined) {
            this.dailyUsage = data.remaining;
          }
        } else if (res.status === 429 && data.needApiKey) {
          alert(data.message);
          this.currentView = 'profile';
        } else {
          alert(data.error || '生成失败');
        }
      } catch (e) {
        alert('生成失败');
      } finally {
        this.generating = false;
      }
    },

    async saveCase() {
      if (!this.token) return;
      try {
        const res = await fetch(API_BASE + '/cases', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + this.token
          },
          body: JSON.stringify({
            title: '案例 ' + Date.now(),
            htmlContent: this.generatedHtml
          })
        });
        if (res.ok) {
          alert('保存成功');
          this.generatedHtml = '';
          this.loadCases();
          this.currentView = 'cases';
        }
      } catch (e) {
        alert('保存失败');
      }
    },

    downloadHtml() {
      const blob = new Blob([this.generatedHtml], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'interactive-lesson.html';
      a.click();
    },

    // 反馈
    async loadFeedbacks(caseId) {
      try {
        const res = await fetch(API_BASE + '/feedback/' + caseId);
        if (res.ok) {
          const data = await res.json();
          this.feedbacks = data.feedbacks || [];
        }
      } catch (e) {
        console.error('加载反馈失败', e);
      }
    },

    async submitFeedback() {
      if (!this.feedbackContent.trim()) return;
      try {
        const res = await fetch(API_BASE + '/feedback/' + this.previewCase.id, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            data: {
              name: this.feedbackName,
              content: this.feedbackContent
            }
          })
        });
        if (res.ok) {
          alert('提交成功');
          this.feedbackContent = '';
          this.loadFeedbacks(this.previewCase.id);
        }
      } catch (e) {
        alert('提交失败');
      }
    },

    // 个人设置
    async saveApiKey() {
      if (!this.token) return;
      try {
        const res = await fetch(API_BASE + '/auth/api-key', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + this.token
          },
          body: JSON.stringify({ apiKey: this.userApiKey })
        });
        if (res.ok) {
          alert('保存成功');
        }
      } catch (e) {
        alert('保存失败');
      }
    },

    async loadMyCases() {
      if (!this.token) return;
      try {
        const res = await fetch(API_BASE + '/cases?limit=100');
        const data = await res.json();
        this.myCases = data.cases.filter(c => c.user_id === this.user.id);
      } catch (e) {
        console.error('加载失败', e);
      }
    },

    viewCaseStats(c) {
      this.viewCase(c);
    },

    formatDate(dateStr) {
      if (!dateStr) return '';
      return new Date(dateStr).toLocaleDateString('zh-CN');
    }
  }
}).mount('#app');